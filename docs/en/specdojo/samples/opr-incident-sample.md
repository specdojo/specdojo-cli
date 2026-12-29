---
specdojo:
  id: specdojo:opr-incident-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-incident-management-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 019b97fc14e0613283b4614acf2a0d84fa1fb3416000533de75e31939d3fdaa6
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System Operations Procedure (Incident Response)

## 1. Overview (incident)

This document is the separate volume that makes “Incident response procedures” of the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`) concrete, and it follows `opr-index` for the conventions on evidence, priority, and approval. For when recording over-the-counter sales, credit, and inventory in the Kinuya Candy Shop sales management system has stopped, it defines the procedures and evidence for the isolation, the switch to paper shop copies of sales, the copying and reconciliation after recovery, and the reporting that the shopkeeper on duty, `OPS`, and `DEV` perform. The purpose is that, even on days when the shop representative is absent, the shopkeeper on duty from the family keeps recording with the same decisions without stopping business, and that no errors in outstanding credit balances and no missed entries remain. Follow the [[specdojo:opd-incident-management-sample|Operations Policy and Design (Incident Response)]] for the conditions that determine the priority and for the decision makers on stopping and switching; this document describes only the procedures.

The following table shows which procedures in this document are affected by the values that are undecided in the operations policy, and how they are handled until decided. When a value is decided, replace the completion condition in the relevant section.

| Unresolved matter                                              | Handling in the procedures until decided                                                                                                                                                     | Affected section             |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| _UNDECIDED_: Recovery deadline for each priority               | Do not assess whether recovery met a target; keep in the incident record the time from when the incident was noticed to when it was recovered                                                | Incident response procedures |
| _UNDECIDED_: Recording method when offline                     | From immediately after noticing that recording is impossible, write all sales on paper shop copies; after returning to recording in the system, copy them into the system and reconcile them | Incident response procedures |
| _UNDECIDED_: Means of emergency contact outside business hours | For an incident noticed outside business hours, tell the shop representative and the next shopkeeper on duty through the contact notebook and orally before opening the next morning         | Incident response procedures |
| _UNDECIDED_: Retention period of evidence                      | Keep the paper shop copies and incident records without deleting them                                                                                                                        | Evidence                     |

## 2. Scope and premises of the procedures

The following table shows the range of incidents that the procedures in this document cover, and the premises for performing the procedures.

| Item                 | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | Incidents in which recording sales, credit, and inventory, or the daily closing, on the one tablet in the shop has become impossible or difficult during business hours                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Out of scope         | Incidents in multiple shops, e-commerce, full-scale accounting, supplier integration, and cashless payment. Announcements to external users and business partners. Delays in purchase orders                                                                                                                                                                                                                                                                                                                                                                                                   |
| Time slot            | Detection and first response during business hours, 10:00 to 18:00. For an incident noticed outside business hours, follow the handling of the unresolved matters in “Overview”                                                                                                                                                                                                                                                                                                                                                                                                                |
| Required permissions | In the sales management system, the shopkeeper on duty uses the permission to record, `OPS` the permission to view, and `DEV` the permission to view records in the maintenance category (the reconciliation of copied records is also done with this permission). `DEV` performs recovery and rollback operations with a different permission, the administrator permission of the hosting environment. For the correction of records by `DEV`, follow the procedure for emergency permissions in the [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]] |
| Means used           | The pad of paper shop copies (always kept next to the register), notices next to the register, the telephone and contact notebook in the shop, the issue management of the project, and the verification environment                                                                                                                                                                                                                                                                                                                                                                           |
| Contact              | During business hours, `OPS` by the telephone in the shop; if there is no answer within 15 minutes, `PO`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

_ASSUMPTION_: No spare tablet is kept. A breakdown of the tablet is handled as P1, in which business continues with paper shop copies until the tablet can be replaced.

## 3. Daily, weekly, and monthly inspection procedures

For the common daily and monthly inspections, see `opr-index`. The following two inspections are added for the procedures in this document, and there is no weekly inspection.

| Frequency              | Procedure                                                                                                                                                                      | Performed by       | Completion condition                                                                                                                        | Evidence                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Daily (before opening) | Check that there is at least one day's worth (20 sheets) of paper shop copies next to the register, and that there are no copies that have not yet been copied into the system | Shopkeeper on duty | At least 20 sheets remain. If there were copies not yet copied into the system, `OPS` was contacted                                         | Record of the daily inspection   |
| Monthly                | From the incident records of the month, count the number of incidents for each priority, the time from noticing to contact, and the cases in which the priority was raised     | `OPS`              | The three values were written in the record of the monthly inspection, and any cases in which the priority was raised were reported to `PO` | Record of the monthly inspection |

## 4. Incident response procedures

### 4.1. Initial action and recovery by priority

The shopkeeper on duty writes the time of noticing, the state of the screen, and the priority on the incident record form before making contact. The following table shows, for each priority, the deadline for the initial action and the operations from isolation to recovery. The deadline for the initial action starts from the “time of noticing” written in the incident record.

| Priority | Condition (business operations to protect)                                   | Target for the initial action                     | Isolation (`DEV`)                                                                                              | First response (shopkeeper on duty)                                                                                                                                                                      | Completion condition of recovery                                                                                                                      | Escalation                                                                    |
| -------- | ---------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| P1       | Either sales or credit cannot be recorded, or the tablet does not start      | Contact `OPS` within 15 minutes of noticing       | Look at the communication line of the shop, the hosting environment, and the most recent change, in that order | Stop new credit entries, and write all sales on paper shop copies from immediately after noticing. If recording cannot be resumed in 30 minutes, follow “Decisions on stopping, switching, and rollback” | One record each of sales, inventory, and credit could be made, and `DEV` reconciled the records copied from the paper shop copies by count and amount | If `OPS` does not answer within 15 minutes, `PO`                              |
| P2       | Recording is possible, but the inventory check or the daily closing is not   | Contact `OPS` by the close of business of the day | Look at the screen of the function concerned and the number of data records                                    | Continue recording; note the received quantities in the contact notebook, and put inventory adjustments on hold                                                                                          | The function concerned works, and the inventory adjustments on hold and the checks for the day were done again                                        | If it is not fixed before opening the next morning either, to `PO` as P1      |
| P3       | Recording can continue with a workaround, such as when the display is broken | Report to `OPS` at the next monthly inspection    | Check the conditions for reproduction at the monthly inspection                                                | Write the workaround operation in the contact notebook, and continue recording                                                                                                                           | The fix was applied with the procedure in “Operational change work”                                                                                   | If the workaround no longer works, raise the priority by one and make contact |

If one incident falls under multiple rows, use the higher priority. When `DEV` has narrowed down the range of the cause (app, data, device, or external), `DEV` tells `OPS`, and `OPS` writes that time in the incident record as the time the isolation was completed, together with the range of the cause.

Within 15 minutes of the time of noticing, `OPS`, having been contacted about P1 or having assessed a liveness notification as P1, tells `PO` by telephone the details of the incident, the request for a decision on the switch, and the prospect of resumption, and writes the time of telling in the incident record. When `OPS` does not answer, the shopkeeper on duty who contacts `PO` tells the same content as far as it is known.

### 4.2. Decisions on stopping, switching, and rollback

The following table shows, for each operation of stopping, switching, and reverting, the conditions for performing it and the decision maker. Until the decision maker decides, the shopkeeper on duty continues business and sales for cash, and in P1 writes all sales on paper shop copies.

_ASSUMPTION_: The switch to paper shop copies is the decision to make paper the official record and stop recording in the system. It is not the condition for starting to write the copies; all copies written from immediately after noticing are subject to copying and reconciliation. When recording resumes before the switch, revert on confirmation by `OPS` without waiting for the decision of `PO`.

| Operation                                                       | Condition for performing it                                                           | Decision maker     | Condition for reverting                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Stop new credit entries                                         | It was noticed that outstanding credit balances cannot be checked                     | Shopkeeper on duty | Recording returned from the paper shop copies to the system, and credit repayments have been reflected               |
| Switch the recording of sales to paper shop copies              | In P1, `OPS` cannot confirm that recording has resumed even 30 minutes after noticing | `PO`               | `OPS` confirmed that one sale and one credit entry can be recorded, and `PO` decided to revert                       |
| Carry the daily closing over to before opening the next morning | In P2, the closing totals do not come out after the close of business                 | `PO`               | The closing totals came out before opening the next morning                                                          |
| Roll back the most recent change                                | Isolation showed that the incident started after the most recent change was applied   | `PO`               | After rolling back, the same checks as at application were completed, as in “Operational change work” of `opr-index` |

If `PO` cannot be reached within 15 minutes, the shopkeeper on duty switches to paper shop copies and waits for contact from `PO`. A rollback is handled as a change needed for the recovery from P1 even during business hours, and its procedure follows “Operational change work” of `opr-index`.

### 4.3. Switching to paper shop copies of sales, and copying and reconciliation

From noticing P1 until returning to recording in the system, proceed in the following order.

1. From immediately after noticing that recording is impossible, the shopkeeper on duty writes the serial number of the copy, the time, the product, the quantity, and the amount for each sale. Write credit repayments on the same pad with the next serial numbers as well, with a “repayment” mark, the amount received, and the customer, and do not reflect them in the balance.
2. When the switch to paper is decided, the shopkeeper on duty writes the time of the switch on the incident record form and stops recording in the system, and tells visitors orally and with a notice next to the register that “checkout takes time” and that “new credit entries are not being accepted”.
3. When the shopkeeper changes, write the number of copies, the time at which credit was stopped, and the records not yet copied into the system in the contact notebook, and tell the next shopkeeper on duty orally.
4. When `PO` decides to revert (or, when recording resumed before the switch, when `OPS` has confirmed that one sale and one credit entry can be recorded), the shopkeeper on duty copies all shop copies of sales into the system in the order of their serial numbers. Shop copies with the “repayment” mark are not copied here, and are handled in step 6. If the same sale already remains in the system, do not copy it, and write its transaction number on the shop copy.
5. `DEV` receives the pad of shop copies from the shopkeeper on duty, matches the serial numbers of the copies of sales one to one with the records in the system, confirms that nothing is uncopied or duplicated, and then compares the count and the total amount. Only count the “repayment” copies, and leave them out as not yet reflected. If everything matches, treat the copies of sales as reconciled, and write the date of the reconciliation on the pad of shop copies.
6. After the reconciliation, the shopkeeper on duty reflects the “repayment” copies in the balances one by one, and marks each copy as reflected. Not reflecting them before the reconciliation prevents them from being reflected twice. `DEV` matches the “repayment” copies one to one with the reflected records, and confirms that the count and the total amount received match.
7. `OPS` writes in the incident record the times of the switch and of reverting (if no switch was made, the time at which it was confirmed that recording had resumed), the numbers of copies of sales and of repayments, and the result of the reconciliation received from `DEV`.

If the reconciliation does not match, `DEV` identifies the shop copies with a difference and checks them with the shopkeeper on duty. Do not do the daily closing until, after the correction, `DEV` has reconciled again and has written what was corrected in the incident record.

### 4.4. Secondary effects during the switch

While the shop does business with paper shop copies, the inventory quantities and records in the system differ from the actual state, so handle them as follows.

- Do not record stockouts or adjust inventory until the copying and reconciliation are finished.
- The nightly backup captures the state before the copying. Confirm in the daily inspection the next morning that the state after the copying was captured by the nightly backup of the following day.
- Do the daily closing after the copying and reconciliation are finished. If they are not finished within the day, carry the daily closing over to before opening the next morning by the decision of `PO`.

### 4.5. Reporting after recovery and recurrence prevention

The following table shows who reports or files what, and by when, after recovery.

| Priority | Content of the report                                                                              | Reported to        | Deadline and means                                                                  | Filing for recurrence prevention                                                           |
| -------- | -------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| P1       | Cause, affected business operations, duration of the switch, result of the reconciliation by `DEV` | `PO`               | By the close of business on the day of recovery, orally and in the contact notebook | `OPS` files the permanent response as an issue in the issue management, and `DEV` fixes it |
| P2       | Cause, checks put on hold, daily closing carried over                                              | `PO`               | Before opening the next morning, in the contact notebook                            | If the cause is not fixed, `OPS` files it as an issue                                      |
| P3       | How to work around it                                                                              | Shopkeeper on duty | Before opening on the next business day, in the contact notebook                    | `OPS` files it as an issue at the next monthly inspection                                  |

For all priorities, `OPS` adds the cause, impact, and recurrence prevention to the incident record, and reports them together to `PO` at the monthly inspection.

## 5. Alert handling procedures

See `opr-index`. When a liveness notification of the hosting environment has been checked and assessed as P1, start from P1 in “Incident response procedures” of this document.

## 6. Backup check and restore procedures

See `opr-index`. When data was lost in P1 and restored, only what was written on the paper shop copies is put back, and its copying (shopkeeper on duty) and reconciliation (`DEV`) are done by the same people and in the same way as in steps 4 to 7 of “Switching to paper shop copies of sales, and copying and reconciliation” in this document.

## 7. Batch reruns and handling of failures

See `opr-index`. A nightly backup that failed or did not run is handled as P2; move to the P1 procedures in this document at the point when the P1 condition in the [[specdojo:opr-batch-sample|Operations Procedure (Batch Reruns)]] is met.

## 8. Operational change work

See `opr-index`. For the rollback of a change that caused an incident, and for the application of a fix to prevent recurrence, follow the stages in “Operational change work” of `opr-index`.

## 9. Procedures for granting and revoking accounts

See `opr-index`. For the permission needed to correct records in the recovery from P1, follow the procedure for emergency permissions in the [[specdojo:opr-access-control-sample|Operations Procedure (Permissions and Accounts)]]; this document has no procedure for granting it.

## 10. First-response procedures for inquiries

See `opr-index`. If a visitor asks about an outstanding credit balance while the shop does business with paper shop copies, answer “We will let you know the balance once our records are back”, and write the customer and the time of acceptance in the contact notebook.

## 11. Evidence

The following table shows where the evidence of the procedures in this document is kept and by which identifiers it is matched.

| Type of evidence                 | Storage location                                                                  | Retention period | Who may view it                        | Minimum identifiers to keep                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------- | ---------------- | -------------------------------------- | ------------------------------------------------------------------------------------------- |
| Incident record                  | Issue management of the project                                                   | _UNDECIDED_      | `OPS`, `DEV`, `PO`                     | `ticket_id`, priority, time of noticing, time the isolation was completed, time of recovery |
| Paper shop copies                | Pad next to the register (after the reconciliation, the document box in the shop) | _UNDECIDED_      | Shopkeeper on duty, `OPS`, `DEV`, `PO` | Serial number of the copy, `ticket_id` of the incident record, date of the reconciliation   |
| Handoff in the contact notebook  | Contact notebook in the shop                                                      | _UNDECIDED_      | Shopkeeper on duty, `OPS`              | Date of entry, time of the change of shopkeeper                                             |
| Change record                    | Issue management of the project                                                   | _UNDECIDED_      | `OPS`, `DEV`, `PO`                     | `ticket_id`, version rolled back to                                                         |
| Record of the daily inspection   | Inspection notebook in the shop (paper)                                           | _UNDECIDED_      | Shopkeeper on duty, `OPS`              | Inspection date, role that inspected                                                        |
| Record of the monthly inspection | Issue management of the project                                                   | _UNDECIDED_      | `OPS`, `PO`                            | `ticket_id`, target month                                                                   |

When a procedure is newly written or revised, `OPS` rehearses once in the verification environment from the start of writing paper shop copies in P1 through the switch, copying, and reconciliation (`DEV` does the reconciliation). Keep the date of the check, the environment of the check, and pass or fail under the `ticket_id` of the record of the monthly inspection of that month.

Before acceptance, carry out a drill of the isolation that simulates a loss of communication, in the verification environment and in the following order.

1. `OPS` cuts the communication, and the shopkeeper on duty writes the time of noticing on the incident record form and makes contact.
2. `DEV` isolates the cause in the order of P1 in the table of “Initial action and recovery by priority”, and tells `OPS` when the range of the cause has been narrowed down.
3. `OPS` writes the time the isolation was completed, judges the difference from the time of noticing with the criterion of `nfr-mnt-001` in the [[specdojo:nfr-maintainability-sample|maintainability requirements]], and keeps the result in the record of the monthly inspection.

## 12. Links to related documents

The following table shows how the decision criteria for the procedures in this document, and the document that this document states its differences from, correspond. This document is a separate volume of `opr-index`, and has no separate volumes of its own.

| Type      | Document ID                                                                                     | Purpose                                                                                                               | Notes   |
| --------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]                 | Check the deadline for the first contact and the escalation contact                                                   | Created |
| Policy    | [[specdojo:opd-incident-management-sample\|Operations Policy and Design (Incident Response)]]   | Check the conditions that determine the priority, the decision makers on stopping and switching, and who is notified  | Created |
| Policy    | [[specdojo:opd-access-control-sample\|Operations Policy and Design (Permissions and Accounts)]] | Check the emergency permissions for correcting records in the recovery from P1                                        | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                         | Document that the differences are stated from. Check the procedures for inspections, alerts, restoration, and changes | Created |
| Procedure | [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]]         | Check the procedure for raising the category to emergency permissions in the recovery from P1 and returning it        | Created |
| Plan      | (None)                                                                                          | The procedures in this document do not refer to migration or switchover plans                                         | -       |

If an operation different from this document was performed in a P1 incident, `OPS` writes the difference in the incident record when reporting after recovery, and revises the relevant procedure in this document at the next monthly inspection. If the priority conditions or decision makers in the operations policy change, revise the tables in “Incident response procedures” and the table of the decisions on stopping and switching at the same time.
