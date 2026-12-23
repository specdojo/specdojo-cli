---
specdojo:
  id: specdojo:opd-monitoring-sample
  type: operations
  status: draft
  rulebook: specdojo:opd-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 233f9b3fff8f6d5a78a87b4926ba4d9e9f0ca74e95daaee146964cd3dc68120d
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: Operations Policy and Design (Monitoring)

## 1. Overview (monitoring)

This document is a separate document that elaborates “Monitoring and alert policy (indicators, thresholds, notification destinations, and initial response)” in the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]]. `opd-index` is authoritative for the monitoring targets and thresholds, and this document defines the operations that each monitoring target protects, the measurement source and the means of notification, the time limit and completion condition of the initial response, and how thresholds are revised. Follow the [[specdojo:prj-overview-sample|Project Overview]] for the purpose and constraints taken as premises.

The shop representative (`PO`) decides the following unresolved matters. Until they are decided, `OPS` (Operations / Release Manager) and the shopkeeper on duty operate according to “Handling until decided” in the table.

| Unresolved matter                                                                               | Decision maker | Handling until decided                                                                                                      | Affected subsection                                                                                       |
| ----------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: Whether `OPS` receives notifications outside business hours immediately            | `PO`           | Only keep a record of notifications outside business hours, and `OPS` checks them together 30 minutes before opening (9:30) | Measurement source and means of notification, time limit and completion condition of the initial response |
| _UNDECIDED_: Whether to use an external monitoring service for up/down monitoring, and the cost | `PO`           | _ASSUMPTION_: Use an external up/down monitoring service that can be used within its free tier                              | Measurement source and means of notification                                                              |
| _UNDECIDED_: Target for the uptime rate within business hours (shared with `opd-index`)         | `PO`           | Only record the up/down notifications and the downtime, and do not use whether the threshold is met for assessment          | Monitoring targets and the operations they protect                                                        |

## 2. Monitoring and alert policy (indicators, thresholds, notification destinations, and initial response)

As in `opd-index`, automatic monitoring is limited to the up/down status of the hosting environment and the after-closing backup, and the shopkeeper on duty finds discrepancies in the daily closing at the daily closing.

### 2.1. Monitoring targets and the operations they protect

`opd-index` defines only the monitoring targets and thresholds. The following table shows, for each monitoring target, the operations it protects and the impact if a problem is not detected (addition). The last column shows the corresponding target among the KPIs (key performance indicators), SLOs (service level objectives), and RPO (recovery point objective) of `opd-index`.

| Monitoring target                         | Operations protected                                             | Impact if not detected                                                                                                                                           | Corresponding target in `opd-index`                                |
| ----------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Up/down status of the hosting environment | Recording over-the-counter sales, inventory, and sales on credit | The shopkeeper on duty continues checkouts without being able to record them, and the records of sales and sales on credit of that day are missing               | KPI “Continuity of records”, SLO “Operation within business hours” |
| After-closing backup                      | Restoring the records up to the previous day                     | When records are lost in an incident, it is not possible to go back to the previous day's closing time, and outstanding credit balances can no longer be checked | RPO (the previous day's closing time until it is decided)          |
| Discrepancy in the daily closing          | Correctness of the sales records and outstanding credit balances | Errors in the records are carried over to the next day and later, and the totals of outstanding credit balances and stockouts differ from reality                | KPI “Continuity of records” and “Stockouts of popular products”    |

### 2.2. Measurement source and means of notification

`opd-index` defines only the thresholds and the notification destinations. The following table elaborates what the measurement is taken from, when it is assessed, and by which means the notification is delivered.

| Monitoring target                         | Measurement source                                                                                        | Time of assessment                                                                                 | Means of notification                                                                    | Type of difference |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------ |
| Up/down status of the hosting environment | _ASSUMPTION_: An external up/down monitoring service checks the response of the login screen every minute | Continuously during business hours, 10:00 to 18:00                                                 | Email to the contact address of `OPS`. Also sent when the response recovers              | Elaboration        |
| After-closing backup                      | Record of the execution result of the backup (success or failure, and the date of the backup)             | At 9:30, 30 minutes before opening, check for a success record from after closing the previous day | Email to the contact address of `OPS`                                                    | Elaboration        |
| Discrepancy in the daily closing          | Difference between cash and the sales records in the daily closing record                                 | At the daily closing on every business day                                                         | The shopkeeper on duty writes it in the daily closing record and tells the `PO` verbally | Addition           |

- For the after-closing backup, “at opening the next morning” in `opd-index` is elaborated as an assessment 30 minutes before opening (9:30). This is so that work on taking the backup again can start before opening.
- The notification destination is the contact address of the contact point; do not register the addresses or phone numbers of individuals.

### 2.3. Time limit and completion condition of the initial response

Follow organization and demarcation of responsibilities in `opd-index` for the conditions of the priorities (P1 and P2) and the contact deadlines, and `opd-incident-management` for the decision to stop. The following table elaborates the initial response of `opd-index`, and defines the time limit from receiving a notification to finishing the initial response, and to whom it is handed off if it is not resolved within the time limit.

| Monitoring target                         | Initial response                                                                                            | Time limit                               | Completion condition                                                                                         | If not resolved within the time limit                                                             |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Up/down status of the hosting environment | `OPS` checks with the shopkeeper on duty whether sales and sales on credit can be recorded                  | Within 10 minutes of the notification    | It is confirmed that recording is possible, and the notification that the response has recovered has arrived | If recording is not possible, make it P1, and ask the developer (`DEV`) to isolate the cause      |
| After-closing backup                      | `OPS` looks at the record of the execution result, and checks whether the backup failed or was not executed | By opening (10:00)                       | `DEV` has been asked to take the backup again, and a record of the request is kept                           | Treat it as P2, and confirm by closing time that day that the backup was taken again successfully |
| Discrepancy in the daily closing          | The shopkeeper on duty reconciles the sales records of the day with the paper copies                        | By the end of the daily closing that day | The cause of the discrepancy is written in the daily closing record, and the difference is back to 0 yen     | The `PO` checks it before opening the next morning (periodic operations in `opd-index`)           |

If `OPS` cannot contact the shopkeeper on duty within 15 minutes of an up/down notification, the P1 contact deadline of `opd-index` is exceeded. In this case, the shopkeeper on duty follows the escalation table of `opd-index` on noticing the abnormality.

Even if an up/down notification is received outside business hours, `OPS` does not start the initial response until the handling of the unresolved matter is decided. If the check at 9:30 finds a record of no response after closing, `OPS` has the shopkeeper on duty check before opening whether sales and sales on credit can be recorded.

### 2.4. Revision of thresholds

`opd-index` does not define the trigger for revising thresholds. This subsection defines the trigger for revision and how to proceed (addition).

- In the monthly inspection, `OPS` counts from the incident records the number of notifications for each monitoring target, and how many of them had no impact on recording (false detections), and keeps them in the record of the monthly inspection.
- If there are 3 or more false up/down detections in a month, `OPS` creates a proposal for changing the threshold (for example, extending “no response for 5 consecutive minutes” to 10 minutes). The thresholds are controlled by `opd-index`, so `OPS` obtains the approval of the `PO` as a change request, and applies the change after revising `opd-index`.
- When a threshold, a time of assessment, or a means of notification is changed, `OPS` revises the procedure in `opr-monitoring` on the same day.

## 3. Links to related documents (`opr` and others)

The following table shows the source of the differences in this document, and where the procedures that carry out the policy of this document are placed.

| Type      | Document ID                                                                                   | Purpose                                                                                                                                | Notes                                       |
| --------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]               | Source of the differences. The monitoring targets, thresholds, and notification destinations, and the priorities and contact deadlines | Revise this document if the controls change |
| Policy    | [[specdojo:opd-incident-management-sample\|Operations Policy and Design (Incident Response)]] | Stop decisions and announcements after an incident becomes P1                                                                          | Created                                     |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                       | Entry point to the monthly inspection procedure                                                                                        | Created                                     |
| Procedure | [[specdojo:opr-monitoring-sample\|Operations Procedure (Alert Handling)]]                     | Checks after receiving a notification, requests to take the backup again, and aggregation of false detections                          | Created                                     |
