---
specdojo:
  id: specdojo:cop-index-sample
  type: operations
  status: draft
  rulebook: specdojo:cop-index-rulebook
  translated_from:
    locale: ja
    source_hash: 118a5c1b928e4d30a4f989f5cb7026333d1fae7369b5f1b7bd778887e754cd09
    date: "2026-12-28"
---

# Cutover Plan (Overall): Kinuya Candy Shop Sales Management System

## 1. Overview (index)

On the switchover day, the products, customers, outstanding credit balances, and current inventory are imported from the notebooks into the sales management system on the shop tablet, and production use starts with parallel recording from the opening at noon. Business stops only for the temporary closure in the morning of the switchover day. This document describes the events and decision points that concern the switchover as a whole, and the work procedure of the stocktaking, import, comparison, and operation check is placed in the separate volume `cop-cutover-day`.

Out of scope are how to create the copying sheets and the details of the comparison method (`dmd-index`), the daily operation of parallel recording after opening (`otp-index`), the migration of past sales notebooks and purchase notebooks, and integration with e-commerce, accounting, and suppliers.

_UNDECIDED_: The switchover day. The shop representative decides it after seeing the results of the migration rehearsal. The times in this document and the separate volume are written relative to 9:00 on the switchover day as T+0:00 (hours:minutes).

## 2. Timeline of the day

The following table shows in time order the events and decision points that concern the switchover as a whole, from the close of business on the previous day to the switch of the authoritative source. Follow “Timeline of the day” in `cop-cutover-day` for the work between them. _ASSUMPTION_: The time required for each piece of work is the time measured in the migration rehearsal plus a margin, and is revised when the results in `mtp-index` are available.

| Time (relative)                                 | Event                                                                                      | Completion condition                                                                                                      | Decision point |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------- |
| T-15:00 (close of business on the previous day) | Close of business and start of the work of the previous day                                | Sales in the shop have stopped                                                                                            | -              |
| T-13:50                                         | Decision on the final stocktaking                                                          | The conditions of GO1 are met                                                                                             | GO1            |
| T+0:00                                          | Start of the switchover work (temporary closure)                                           | The people who perform the work are all in the shop, and the start is written in the contact group chat of the shop       | -              |
| T+1:25                                          | Decision on the comparison results                                                         | The conditions of GO2 are met                                                                                             | GO2            |
| T+2:10                                          | Deadline for importing again                                                               | If the import was done again, the conditions of GO2 were met in the renewed comparison                                    | GO2            |
| T+2:30                                          | Deadline for the operation check and decision on opening                                   | The conditions of GO3 are met                                                                                             | GO3            |
| T+3:00 (noon)                                   | Opening and start of parallel recording                                                    | The first sale is recorded in both the notebook and the system                                                            | -              |
| T+9:00 (after the close of business)            | Daily closing and end report of the day                                                    | The discrepancy field of the daily closing is filled in, and the decision results and failures are copied to the register | -              |
| T+7 days and 9:00 (after the close of business) | Daily closing on the last day of parallel recording and switch of the authoritative source | The conditions of GO4 are met                                                                                             | GO4            |

## 3. Work procedure checklist

The following table shows, in the order it is performed, the work that concerns the switchover as a whole. Follow “Work procedure checklist” in `cop-cutover-day` for the work from the stocktaking to the opening.

| Step | Work                                                                                                                            | Performed by                   | Evidence                                                                   | Notes                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Decide GO1                                                                                                                      | Shop representative            | GO1 field in the migration work log                                        | Performed after step 2 of the separate volume. Postpone if it fails                                                                                                             |
| 2    | Write the start of the switchover work in the contact group chat of the shop                                                    | Developer                      | Message about the start in the chat                                        | T+0:00. After this, go on to step 6 of the separate volume                                                                                                                      |
| 3    | Decide GO2                                                                                                                      | Shop representative            | GO2 field in the migration work log                                        | Performed after step 9 of the separate volume. If there are discrepancies, go on to step 10 of the separate volume, and decide again with the results of the renewed comparison |
| 4    | Decide GO3, and decide on opening                                                                                               | Shop representative            | GO3 field in the migration work log                                        | Performed after step 11 of the separate volume. Roll back if it fails                                                                                                           |
| 5    | Do the daily closing, copy the decision results and failures to the project register, and write the end report                  | Shop representative, developer | Daily closing record, `decision` and `issue` items in the project register | T+9:00                                                                                                                                                                          |
| 6    | After the daily closing on the last day of parallel recording, decide GO4, and decide on the switch of the authoritative source | Shop representative            | Daily closing record, `decision` item in the project register              | T+7 days and 9:00. Follow `otp-index` for parallel recording until then                                                                                                         |

## 4. Owners / contact chain

The following table shows the roles that act on the switchover day and the contact points for them. Personal phone numbers are placed in the internal contact list “Kinuya contact list” outside the repository, and are not written in this document. People who are in the shop may tell each other in person.

| Role                                   | Owner                      | Contact                        | Notes                                                                                                                                   |
| -------------------------------------- | -------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Person responsible for the switchover  | Shop representative        | Contact group chat of the shop | If not reachable, the landline of the shop. Decides on GO/NO-GO, postponement, and rollback                                             |
| Performing the switchover              | Developer                  | Contact group chat of the shop | Import, creation of the comparison sheets, and the first isolation of the cause of failures                                             |
| Read-through check of the comparison   | Peer reviewer              | Contact group chat of the shop | Reads the comparison sheets through against the original notebooks as a third party                                                     |
| Shopkeeping and operation check        | Family user representative | Contact group chat of the shop | On noticing a mismatch in the records after opening, leaves it in the shopkeeping memo on the spot                                      |
| Technical support (escalation contact) | Technical mentor           | Contact group chat of the shop | If not reachable, the contact in the “Kinuya contact list”. Follow “Decisions on failure and escalation” for the conditions for calling |
| Inquiries from visitors                | Shop representative        | Counter in the shop            | Inquiries during the temporary closure are accepted on the landline of the shop                                                         |

## 5. Execution conditions (conditions to complete in advance)

To start the switchover, each of the following conditions must be met by its “When to check” in the table. If any is not met, the shop representative decides according to “Handling when not met” in the table. Follow `cop-cutover-day` for the conditions specific to the import work.

| Condition to complete in advance                                                                                        | When to check                                                 | Handling when not met                                                                       | Decision maker      |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------- |
| In the migration rehearsal, the import and comparison passed, and the work finished by T+2:30                           | One week before the switchover day                            | Postponement. Decide how to shorten the working time, and do the rehearsal again            | Shop representative |
| The read-through check of all records in the copying sheets against the original notebooks is done                      | Before the first rehearsal, 21 days before the switchover day | Postponement. Set a new switchover day after the read-through check is done                 | Shop representative |
| The notice of the temporary closure has been posted since one week before                                               | One week before the switchover day                            | Postponement. Set a new switchover day one week after the notice is posted                  | Shop representative |
| The shop representative, developer, peer reviewer, and family user representative are in the shop from T+0:00 to T+3:00 | The day before the switchover day                             | Postponement. If the developer cannot come, always postpone, because there is no substitute | Shop representative |
| The final stocktaking is finished (GO1)                                                                                 | T-13:50 on the previous day                                   | Postponement. Continue business with the notebooks                                          | Shop representative |

## 6. Switchover decision points (GO/NO-GO)

The following table shows what must be met at each decision point to go on, and what to do if it is not met. Follow `cop-cutover-day` for the evidence with which the conditions of GO1 to GO3 are checked. The decision maker copies the decision results and the invocation of the rollback to `decision` items in the project register, and the failures and the remaining work to `issue` items. The deadline for copying is the end report (T+9:00) for those of the switchover day, and, for those in the period of parallel recording after that (including the decision at GO4), the same day as the decision, invocation, or occurrence.

| Decision point | Condition                                                                                                                                                                                                                                                                                                                                                                                                                                       | Decision maker      | Handling on failure                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GO1            | By T-13:50, the quantities of all products are filled in on the final stocktaking sheet (0 blanks), and the shop representative has checked it                                                                                                                                                                                                                                                                                                  | Shop representative | Postponement. Set a new switchover day, and continue business with the notebooks                                                    |
| GO2            | The discrepancies in the counts of products and customers, the inventory quantities of all products, and the outstanding credit balances, per customer and in total, are all 0, and the differences in the sample comparison are 0 except for the tolerance (follow `dmd-index`). If this is not met, it is met in the renewed comparison by T+2:10                                                                                             | Shop representative | Alternative procedure. Correct the discrepancies and import again (once at most). If the conditions are not met by T+2:10, postpone |
| GO3            | By T+2:30, with each of the accounts of the shop representative and the family user representative, one cash sale and one credit sale were recorded and could be canceled, and after the cancellation the inventory quantities and outstanding credit balances returned to the values before the recording. The change of a selling price with the account of the family user representative was refused, and the selling price has not changed | Shop representative | Rollback. Do not use the imported data, and open with only the notebooks                                                            |
| GO4            | In the daily closing at T+7 days, the discrepancies in the sales amount and the total outstanding credit balance are 0 yen, or the reason for the discrepancy is in the discrepancy field of the daily closing                                                                                                                                                                                                                                  | Shop representative | Postponement. Extend parallel recording, and continue with the notebooks as the authoritative source                                |

## 7. Rollback procedure

The rollback is invoked in either of the following cases.

- When GO3 fails
- When, during the period of parallel recording, the person responsible for the switchover decided on a rollback because of a failure of severity “High” in “Decisions on failure and escalation” (including events treated as “High” in the separate volume)

The recovery policy is to return to the old system, that is, to the state in which business is done with only the notebooks. Because the notebooks are the authoritative source during the period of parallel recording, no records are lost. The data imported into the system is kept without being erased, and when the switchover is done again, it is imported again with the full replacement in `dmd-index`.

The following table lists the steps of the rollback in the order they are performed, and shows the condition under which each step can be called done. The rollback is complete when the completion condition of the last step is met.

| Step | Work                                                                                                          | Performed by                   | Evidence                                                                          | Completion condition                                                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Write the invocation of the rollback and the reason in the contact group chat of the shop                     | Shop representative            | Message about the invocation in the chat                                          | Everyone replied in the chat that they received it                                                                                                                              |
| 2    | Carry out “Rollback procedure” in `cop-cutover-day` to the end                                                | Follow `cop-cutover-day`       | Follow `cop-cutover-day`                                                          | All the steps of the separate volume have met their completion conditions                                                                                                       |
| 3    | Copy the decision to invoke it to a `decision` item in the project register, and the cause to an `issue` item | Shop representative, developer | Records in both items                                                             | The conditions for doing it again and the setting of a new switchover day are written as open questions in both items                                                           |
| 4    | Record one cash sale and one credit sale in the notebooks, marked “Trial”, and cross them out after checking  | Family user representative     | Crossed-out “Trial” lines in the sales notebook and the regular customer notebook | The sale and the credit could be recorded with only the notebooks, and the “Trial” lines are crossed out and not included in the sales amount or the outstanding credit balance |

## 8. Decisions on failure and escalation

The SLO (service level objective) of the switchover day is “Business stops only for the temporary closure in the morning, and the shop opens at noon”. The following table shows, for each severity of failure, which of continuation, postponement, and rollback is chosen from the SLO deviation and the prospect of recovery.

| Severity | Decision criterion (SLO deviation and prospect of recovery)                                                                               | Response                                                                                                              | Decision maker                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| High     | Before opening: discrepancies in the comparison remain at T+2:10, and the work is not in time for the opening at noon                     | Postponement. Open at noon with only the notebooks                                                                    | Person responsible for the switchover |
| High     | Before opening: recording is impossible in the operation check, and there is no prospect that it will be fixed by T+2:30                  | Rollback                                                                                                              | Person responsible for the switchover |
| High     | After opening: sales cannot be recorded for more than 15 minutes, and there is no prospect that it will be fixed by the close of business | Rollback                                                                                                              | Person responsible for the switchover |
| Medium   | After opening: sales cannot be recorded, but there is a prospect that it will be fixed by the close of business                           | Continuation. Write the sales that cannot be recorded only in the notebook, and add them at the daily closing         | Person responsible for the switchover |
| Low      | Recording is possible, but there are unclear points of operation, the display is slow, or there are printing problems                     | Continuation. Write the time and operation in the shopkeeping memo, and pass it to the developer at the daily closing | Developer                             |

The contact path is as follows.

1. The person who noticed it (the shopkeeper or a person performing the work) writes what happened, the time, and the operation that stopped in the contact group chat of the shop.
2. The developer isolates the cause. If it cannot be isolated in 15 minutes, the developer consults the technical mentor.
3. The developer tells the person responsible for the switchover the severity and the prospect of recovery, and the person responsible for the switchover decides the response with the table above. When no prospect of recovery can be established, treat it as having no prospect that it will be fixed. When the chat cannot be used, use the landline of the shop.

## 9. Announcement (user notice / downtime notice)

The following table shows what visitors are told, when, and how, and what is left as evidence that they were told. Do not write internal contacts or work procedures in the announcement. Follow `cop-cutover-day` for the announcement to suppliers.

| Who is notified                  | Means                                       | Timing                                                         | Downtime and range of impact                                                                                                                                                                | Contact for inquiries | Evidence of delivery                                          |
| -------------------------------- | ------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------- |
| Visitors                         | Notice in the shop                          | From one week before the switchover day until the day          | Temporary closure from 9:00 to 12:00 on the switchover day. Business as usual from 12:00                                                                                                    | Counter in the shop   | Photo of the notice with the date of posting written on it    |
| Regular customers who use credit | Tell them orally when they come to the shop | From one week before the switchover day until the previous day | The hours of the temporary closure, and that outstanding credit balances do not change before and after the switchover. Checkout takes a little longer for one week from the switchover day | Counter in the shop   | Record sheet of the announcement with the date they were told |

Renewed announcement when the plan changes: When a postponement or rollback is decided, replace the notice within the same day, and write the new switchover day (if it is undecided, “We will let you know as soon as it is decided”). Keep a photo of the replaced notice as the evidence of delivery.

## 10. Related documents

Separate volume: `cop-cutover-day` ([[specdojo:cop-sample|Cutover Plan: Import and Opening on the Switchover Day]])

When a decision point, time, or step in this document changes, revise the following deliverables.

- `cop-cutover-day`: The reference for the times, and the work performed between the decision points.
- `mip-index`: Authoritative source for the conditions of the decision points GO1 to GO4 and the rollback policy. If this document disagrees with it, treat `mip-index` as authoritative and correct this document.
- `dmd-index`: Methods of the import and comparison and the time required. Revise it when the times from the import to the comparison (T+0:10 to T+2:10) change.
- `mtp-index`: Results of the migration rehearsal. The times from T+0:10 to T+2:30 in this document and the separate volume are confirmed with these results.
- `otp-index`: Operation of parallel recording after opening and the contact for inquiries. Revise it when the severity of failures or the contact path changes.
