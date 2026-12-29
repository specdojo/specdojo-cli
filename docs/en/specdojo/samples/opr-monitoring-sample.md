---
specdojo:
  id: specdojo:opr-monitoring-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-monitoring-sample
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: f9e94e9ae30b055afadbcb7a18efdf5f3655cd1c68e90830963703051fbd14a0
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System Operations Procedure (Alert Handling)

## 1. Overview (monitoring)

This document states the differences from the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`) and makes it concrete, and defines the procedures from receiving a monitoring notification to finishing the check, interim response, and permanent response. The purpose is to make it possible to notice a stop of the hosting environment or a failure of the nightly backup during business or before opening. After noticing, `OPS` and the shopkeeper on duty go on to the switch to paper shop copies of sales or to a new capture with the same decisions, before records of over-the-counter sales, inventory, and credit are missed. Follow `opd-index` for the monitoring targets and thresholds, and the [[specdojo:opd-monitoring-sample|Operations Policy and Design (Monitoring)]] for the sources of measurement, the means of notification, and the time limits of the initial action; this document describes only the procedures. Follow `opr-index` for the common conventions on evidence, priority, and approval.

The following table shows which procedures in this document are affected by the values that are undecided in the operations policy, and how they are handled until decided. When a value is decided, replace the completion condition in the relevant section.

| Unresolved matter                                                                                    | Handling in the procedures until decided                                                                                               | Affected section                                                |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| _UNDECIDED_: Whether `OPS` receives notifications outside business hours immediately                 | Do not start the initial action for notifications outside business hours; `OPS` looks at them together in the check at 9:30            | Scope and premises of the procedures, Alert handling procedures |
| _UNDECIDED_: Whether to use an external monitoring service for the liveness monitoring, and the cost | _ASSUMPTION_: An external liveness monitoring service that can be used free of charge checks for a response every minute               | Scope and premises of the procedures                            |
| _UNDECIDED_: Target for availability during business hours                                           | Only keep the liveness notifications and the length of stops in the incident record, and do not assess whether the target was achieved | Alert handling procedures, Evidence                             |

## 2. Scope and premises of the procedures

The following table shows the systems and environments that the procedures in this document cover, and the premises for performing the procedures.

| Item                 | Description                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | The three monitoring targets, which are the liveness of the production hosting environment, the execution result of the nightly backup, and discrepancies in the daily closing, and the response after receiving their notifications                                                                                                                                             |
| Out of scope         | A stop of the verification environment (no notification; `DEV` fixes it when it is noticed), the repair of the communication line in the shop itself, and abnormalities other than the monitoring targets (handled in “Incident response procedures”)                                                                                                                            |
| Time slot            | Liveness monitoring during business hours, 10:00 to 18:00; the check of the nightly backup at 9:30, 30 minutes before opening; and discrepancies in the daily closing at the time of the daily closing after the close of business                                                                                                                                               |
| Required permissions | `OPS` looks at the records of execution results and the notification history of the monitoring service with the permission to view. `DEV` performs the new capture and the fix of the cause with the administrator permission of the hosting environment. This permission is separate from the maintenance category of the sales management system (which can only view records) |
| Means used           | The external liveness monitoring service (_ASSUMPTION_), email to the contact address of `OPS`, the telephone in the shop, and the issue management of the project                                                                                                                                                                                                               |
| Contact              | Notifications of liveness and the nightly backup arrive at the contact address of `OPS`. The shopkeeper on duty tells `PO` orally about discrepancies in the daily closing. If `OPS` does not answer within 15 minutes, the shopkeeper on duty contacts `PO`, following the contacts in `opr-index`                                                                              |

## 3. Daily, weekly, and monthly inspection procedures

For the common daily and monthly inspections, see `opr-index`. The following three inspections are added for the procedures in this document, and there is no weekly inspection.

| Frequency    | Procedure                                                                                                                                               | Performed by | Completion condition                                                                                                                      | Evidence                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Daily (9:30) | Look at the record of the execution result of the nightly backup, and at the history of liveness notifications that arrived after the close of business | `OPS`        | There is a success record for the day. If there was none, or if there was a record of no response, went on to “Alert handling procedures” | Record of the daily inspection   |
| Monthly      | From the incident records, count for each monitoring target the number of notifications of the month and how many of them ended as false positives      | `OPS`        | The counts were written for all three monitoring targets                                                                                  | Record of the monthly inspection |
| Monthly      | If there were 3 or more liveness false positives in the month, file a proposal to change the threshold as an issue                                      | `OPS`        | The proposal was filed, or it was recorded that there were fewer than 3                                                                   | Record of the monthly inspection |

## 4. Incident response procedures

See `opr-index`. The isolation, first response, and recovery after an alert has become P1 or P2 are done with “Incident response procedures” of `opr-index` and with the [[specdojo:opr-incident-sample|Operations Procedure (Incident Response)]]; this document covers up to the handoff. The following table shows the priority with which the incident is handed off, and what must be written in the incident record by the time of the handoff.

| Result of the alert                                              | Priority | Handoff destination                                          | What to write in the incident record at the handoff                                                                          |
| ---------------------------------------------------------------- | -------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Recording is not possible, found through a liveness notification | P1       | `DEV` (isolation), “Incident response procedures”            | The time of the notification, the time of checking with the shopkeeper on duty, and the operation that could not be recorded |
| No success record of the nightly backup                          | P2       | `DEV` (new capture), “Batch reruns and handling of failures” | The result of the check at 9:30, and whether it failed or did not run                                                        |
| A discrepancy in the daily closing does not return to 0 yen      | P2       | `PO` (check the next morning)                                | The amount of the difference, and the range of the paper shop copies compared                                                |

## 5. Alert handling procedures

The following table shows the operations of each stage after receiving a notification, and the conditions for going on to the next stage. A false positive is handled as a branch of the check stage, and the priority conditions follow “Incident response procedures” of `opr-index`.

| Stage              | Procedure                                                                                                                                                                                                                                                                                                              | Performed by | Time limit                                                                            | Completion condition                                                                                                                                                                     | Evidence        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Check              | For liveness, call the shopkeeper on duty, and check whether one sale and one credit entry can be recorded. For the nightly backup, look at the record of the execution result to see whether it failed or did not run                                                                                                 | `OPS`        | For liveness, within 10 minutes of the notification; for the nightly backup, by 10:00 | It was decided whether it is an incident or a false positive, and for an incident, the priority was written in the incident record                                                       | Incident record |
| Interim response   | For liveness, if recording is not possible, go on to “Incident response procedures” as P1; for the nightly backup, request a new capture from `DEV` as P2                                                                                                                                                              | `OPS`        | Immediately after the check is finished                                               | The incident record has a record of having gone on to the procedure of the handoff destination. If a function was stopped, the table of the decisions on stopping functions was followed | Incident record |
| Permanent response | Fix the cause, and apply the fix to production with the procedure in “Operational change work”                                                                                                                                                                                                                         | `DEV`        | By the next monthly inspection                                                        | On the business day after the application, no notification with the same cause has come from the same monitoring                                                                         | Change record   |
| False positive     | For liveness, if the shopkeeper on duty could make one record and there is also a response in the recheck 5 minutes later, write “false positive” and the likely cause in the incident record, and end it. End a false positive of the nightly backup with the condition in “Alert handling procedures” of `opr-index` | `OPS`        | The same as the time limit of the check                                               | The incident record has “false positive” and the cause, and the recovery notification has arrived                                                                                        | Incident record |

For the decision to stop a function in alert handling, follow the next table. Stop only part of the recording in the shop, and do not stop the hosting environment itself.

| What is stopped             | Condition for stopping                                                      | Role that decides  | Handling after stopping                                                                                    | Condition for resuming                                                                                |
| --------------------------- | --------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| New credit entries          | On a liveness notification, the shopkeeper on duty cannot record credit     | Shopkeeper on duty | Do not accept credit, and continue only sales for cash                                                     | One sale and one credit entry could be recorded                                                       |
| All recording on the tablet | Recording cannot be resumed even 30 minutes after the liveness notification | `PO`               | Switch to paper shop copies, and copy them into the system after recovery (“Incident response procedures”) | One record each of sales, inventory, and credit could be made, and the copied records were reconciled |

If `PO` cannot be contacted within 15 minutes, the shopkeeper on duty switches to paper shop copies and waits for contact from `PO`.

Handle false positives as follows.

- Condition for closing: Follow the false positive row in the table of the operations of each stage.
- Adjusting a threshold: Follow the monthly inspection for filing a proposal to change it (e.g. extend the no-response time from 5 minutes to 10 minutes). Because thresholds are values controlled in `opd-index`, revise `opd-index` first, and then apply the change with the procedure in “Operational change work”. At the monthly inspection of the month after the application, `OPS` confirms that the number of false positives has become fewer than 3.
- Suppression: `DEV` stops the notifications of the monitoring service only while it is known that responses stop because of change work after the close of business, such as a version update. Write the times at which they were stopped and resumed in the change record, and after the work ends, resume the notifications and confirm that there is a response. Do not suppress notifications during business hours.

## 6. Backup check and restore procedures

See `opr-index`. This document covers up to checking that there is no success record of the backup and requesting a new capture; restoration and the restoration drill are done with “Backup check and restore procedures” of `opr-index`.

## 7. Batch reruns and handling of failures

See `opr-index`. For the premises, the maximum, and the prevention of duplicates in a new capture of the nightly backup, follow “Batch reruns and handling of failures” of `opr-index` and the [[specdojo:opr-batch-sample|Operations Procedure (Batch Reruns)]]. Keep the result of a new capture requested from `DEV` in the interim response of this document by writing the `run_id` under the `ticket_id` of the same incident record.

## 8. Operational change work

The following table shows the approval of changes related to monitoring, and the conditions for reverting them. For the procedure and checks of the application, follow “Operational change work” of `opr-index`.

| Type of change                                     | Approver | Conditions for performing it                                             | Completion condition                                                                                                   | Rollback condition                                                                               | Evidence                                         |
| -------------------------------------------------- | -------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Change of a threshold or of the time of assessment | `PO`     | After `opd-index` has been revised. Apply it after the close of business | The response was stopped in the verification environment, and the notification arrived with the changed threshold      | On the next business day, no notification arrives although the response stopped                  | Change record (differences, approval, execution) |
| Change of the contact address for notifications    | `PO`     | After the close of business                                              | A test notification arrives at the new address and does not arrive at the old address                                  | The test notification does not arrive at the new address                                         | Change record (differences, approval, execution) |
| Suppression of notifications                       | `OPS`    | Only during change work after the close of business                      | After the work ended, the notifications were resumed, and it was confirmed that a notification of the response arrives | If the suppression cannot be lifted, return the suppression setting to its state before the work | Change record (differences, execution)           |

Because changing a threshold or notification destination also changes the time limits and completion conditions in this document and the way of counting in the monthly inspection, `OPS` revises this document on the day on which the change was applied.

## 9. Procedures for granting and revoking accounts

See `opr-index`. `OPS` handles the monitoring service and the contact address as shared by the contact point, and no personal accounts are created.

## 10. First-response procedures for inquiries

See `opr-index`. When an inquiry such as “the screen does not open” is received from the shopkeeper on duty, start from the check stage in this document, regardless of whether there was a notification.

## 11. Evidence

The following table shows the evidence kept in the procedures of this document, and the identifiers used for matching. The incident record, change record, and record of the monthly inspection are the same records as in the evidence of `opr-index`, and the identifiers of this document are added to them. The notification history is evidence added in this document. For the handling of undecided retention periods, follow the unresolved matters in “Overview (index)” of `opr-index`.

| Type of evidence                 | Storage location                      | Retention period | Who may view it    | Minimum identifiers to keep                                                       |
| -------------------------------- | ------------------------------------- | ---------------- | ------------------ | --------------------------------------------------------------------------------- |
| Incident record                  | Issue management of the project       | _UNDECIDED_      | `OPS`, `DEV`, `PO` | `ticket_id`, monitoring target, time of the notification, priority                |
| Notification history             | Inbox of the contact address of `OPS` | _UNDECIDED_      | `OPS`              | Date and time of receipt, monitoring target                                       |
| Change record                    | Issue management of the project       | _UNDECIDED_      | `OPS`, `DEV`, `PO` | `ticket_id`, thresholds and notification destinations before and after the change |
| Record of the monthly inspection | Issue management of the project       | _UNDECIDED_      | `OPS`, `PO`        | `ticket_id`, target month, number of notifications and number of false positives  |

When a procedure is newly written or revised, rehearse the following once each in the verification environment: that a notification arrives when the liveness response is stopped, and that the check at 9:30 goes on to P2 when there is no success record of the backup. Keep in the record of the monthly inspection the date of the check, the environment of the check, the procedure concerned, the `ticket_id`, and pass or fail as the result of the rehearsal.

## 12. Links to related documents

The following table shows the decision criteria for this document, and where the procedures that this document hands off to are placed.

| Type      | Document ID                                                                                   | Purpose                                                                                                                                     | Notes   |
| --------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]               | Check the priority conditions, the deadlines for contact, and the change management of thresholds                                           | Created |
| Policy    | [[specdojo:opd-monitoring-sample\|Operations Policy and Design (Monitoring)]]                 | Check the sources of measurement, the means of notification, and the time limits of the initial action                                      | Created |
| Policy    | [[specdojo:opd-incident-management-sample\|Operations Policy and Design (Incident Response)]] | Check which functions are stopped, who decides, and the handling when `PO` cannot be reached                                                | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                       | Document that the differences are stated from. Common conventions on evidence, priority, and approval, and the incident response procedures | Created |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]                    | Switch to paper shop copies in P1, and copy them into the system after recovery                                                             | Created |
| Procedure | [[specdojo:opr-batch-sample\|Operations Procedure (Batch Reruns)]]                            | Take again the nightly backup handed off in P2                                                                                              | Created |
| Plan      | (None)                                                                                        | The procedures in this document do not refer to migration or switchover plans                                                               | -       |

If the thresholds, means of notification, or time limits of the initial action in the operations policy change, revise the time limits and completion conditions in “Alert handling procedures” of this document at the same time.
