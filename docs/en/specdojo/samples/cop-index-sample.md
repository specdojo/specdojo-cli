---
specdojo:
  id: specdojo:cop-index-sample
  type: operations
  status: draft
  rulebook: specdojo:cop-index-rulebook
  translated_from:
    locale: ja
    source_hash: 3d45326bf5ddbfc6e82bc316b059fd5ec872911200f34892916472bc35ca973a
    date: "2026-12-25"
---

# Cutover Plan (Overall): Kinuya Candy Shop Sales Management System

## 1. Overview (index)

On the switchover day, the products, customers, outstanding credit balances, and current inventory are imported from the notebooks into the sales management system on the shop tablet, and production use starts with parallel recording from the opening at noon. Business stops only for the temporary closure in the morning of the switchover day.

Out of scope are how to create the copying sheets and the details of the comparison method (`dmd-index`), the daily operation of parallel recording after opening (`otp-index`), the migration of past sales notebooks and purchase notebooks, and integration with e-commerce, accounting, and suppliers.

_UNDECIDED_: The switchover day. The shop representative decides it after seeing the results of the migration rehearsal. The times in this document are written relative to 9:00 on the switchover day as T+0:00.

## 2. Timeline of the day

The following table lists in time order the events from the close of business on the previous day to the switch of the authoritative source, and shows the condition under which each event can be called finished and the decision point there. _ASSUMPTION_: The time required for each piece of work is the time measured in the migration rehearsal plus a margin, and is revised when the results in `mtp-index` are available.

| Time (relative)                                 | Event                                                                                      | Completion condition                                                                                                                                                                                   | Decision point |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| T-15:00 (close of business on the previous day) | Close of business and start of the final stocktaking                                       | The entries of the day in the sales notebook are closed, and sales in the shop have stopped                                                                                                            | -              |
| T-13:50                                         | End of the final stocktaking                                                               | The current inventory of all products is written on the final stocktaking sheet, and the shop representative has checked it                                                                            | GO1            |
| Within the previous day (after GO1)             | Finalizing of the copying sheets                                                           | The quantities of the final stocktaking are copied into the inventory field, and the outstanding credit balances are updated to the values of the last rows and read through                           | -              |
| T+0:00                                          | Start of the switchover work (temporary closure)                                           | The people who perform the work are all in the shop, and the start is written in the contact group chat of the shop                                                                                    | -              |
| T+0:10                                          | Import of the copying sheets                                                               | The import of products, customers, outstanding credit balances, and current inventory finished without errors                                                                                          | -              |
| T+1:25                                          | Comparison of the counts, samples, outstanding credit balances, and inventory quantities   | In the comparison sheets, the discrepancies in the counts, outstanding credit balances, and inventory quantities are 0, the sample comparison passed, and the peer reviewer did the read-through check | GO2            |
| T+2:10                                          | Deadline for importing again                                                               | If there were discrepancies at GO2, the corrected sheets were imported again, and the conditions of GO2 were met in the renewed comparison                                                             | GO2            |
| T+2:10                                          | Operation check                                                                            | One cash sale and one credit sale were recorded and could be canceled                                                                                                                                  | GO3            |
| T+2:30                                          | Deadline for the operation check                                                           | The conditions of GO3 are met, also when the import was done again                                                                                                                                     | GO3            |
| T+2:50                                          | Preparation for opening                                                                    | The tablet and the notebooks are placed side by side in the shop, and the shopkeeper has been told that parallel recording starts                                                                      | -              |
| T+3:00 (noon)                                   | Opening and start of parallel recording                                                    | The first sale is recorded in both the notebook and the system                                                                                                                                         | -              |
| T+9:00 (after the close of business)            | Daily closing and end report of the day                                                    | The discrepancy field of the daily closing is filled in, and the decision results and failures are copied to the registers                                                                             | -              |
| T+7 days and 9:00 (after the close of business) | Daily closing on the last day of parallel recording and switch of the authoritative source | The discrepancies in the sales amount and the total outstanding credit balance are 0 yen, or the reason for the discrepancy is in the discrepancy field of the daily closing                           | GO4            |

## 3. Work procedure checklist

The following table lists the work of the switchover day in the order it is performed, and shows who does it and what must be left for it to be regarded as done.

| Step | Work                                                                                                                                                             | Performed by                                    | Evidence                                                                   | Notes                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1    | After the close of business, count the current inventory of all products, and write it on the final stocktaking sheet                                            | Shop representative, developer                  | Final stocktaking sheet                                                    | If the counting does not finish, postpone at GO1                        |
| 2    | Copy the quantities of the final stocktaking into the inventory field of the copying sheet                                                                       | Developer                                       | Inventory field of the copying sheet                                       | Finish within the previous day                                          |
| 3    | Update the outstanding credit balances in the copying sheet to the values of the last rows, and read them through against the original notebook                  | Developer, peer reviewer                        | Read-through marks in the copying sheet                                    | Finish within the previous day                                          |
| 4    | Write the start of the switchover work in the contact group chat of the shop                                                                                     | Developer                                       | Message about the start in the chat                                        | T+0:00                                                                  |
| 5    | Check the charge and screen lock of the tablet, issue each account, and set the permissions                                                                      | Developer                                       | Work log sheet with marks in the check fields                              | Follow `otp-index` for issuing the accounts and setting the permissions |
| 6    | Import the copying sheets                                                                                                                                        | Developer                                       | Execution record of the import                                             | Importing again is allowed once at most, before opening                 |
| 7    | Create the comparison sheets of the counts, samples, outstanding credit balances, and inventory quantities, and read them through against the original notebooks | Developer, peer reviewer                        | 3 kinds of comparison sheets (with read-through marks)                     | Follow `dmd-index` for the method of the comparison                     |
| 8    | Decide GO2                                                                                                                                                       | Shop representative                             | GO2 field in the work log sheet                                            | If there are discrepancies, return to step 6                            |
| 9    | Record one cash sale and one credit sale, and cancel them                                                                                                        | Shop representative, family user representative | Photos of the screens of the operation check                               | Check that the canceled records do not affect the balance               |
| 10   | Decide GO3, and decide on opening                                                                                                                                | Shop representative                             | GO3 field in the work log sheet                                            | Roll back if it fails                                                   |
| 11   | Open, and record the first sale in both the notebook and the system                                                                                              | Family user representative                      | First record in the sales notebook and in the system                       | T+3:00                                                                  |
| 12   | Do the daily closing, copy the decision results and failures to the project register, and write the end report                                                   | Shop representative, developer                  | Daily closing record, `decision` and `issue` items in the project register | T+9:00                                                                  |

## 4. Owners and contact chain

The following table shows the roles that act on the switchover day and the contact points for them. Personal phone numbers are placed in the internal contact list “Kinuya contact list” outside the repository, and are not written in this document.

| Role                                   | Owner                      | Contact                        | Notes                                                                                                                                   |
| -------------------------------------- | -------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Person responsible for the switchover  | Shop representative        | Contact group chat of the shop | If not reachable, the landline of the shop. Decides on GO/NO-GO, postponement, and rollback                                             |
| Performing the switchover              | Developer                  | Contact group chat of the shop | Import, creation of the comparison sheets, and the first isolation of the cause of failures                                             |
| Read-through check of the comparison   | Peer reviewer              | Contact group chat of the shop | Reads the comparison sheets through against the original notebooks as a third party                                                     |
| Shopkeeping and operation check        | Family user representative | Contact group chat of the shop | On noticing a mismatch in the records after opening, leaves it in the shopkeeping memo on the spot                                      |
| Technical support (escalation contact) | Technical mentor           | Contact group chat of the shop | If not reachable, the contact in the “Kinuya contact list”. Follow “Decisions on failure and escalation” for the conditions for calling |
| Inquiries from visitors                | Shop representative        | Counter in the shop            | Inquiries during the temporary closure are accepted on the landline of the shop                                                         |

## 5. Execution conditions (conditions to complete in advance)

To start the switchover, each of the following conditions must be met by its “When to check” in the table. If any is not met, the shop representative decides according to “Handling when not met” in the table.

| Condition to complete in advance                                                                                        | When to check                      | Handling when not met                                                                       | Decision maker      |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- | ------------------- |
| In the migration rehearsal, the import and comparison passed, and the work finished by T+2:30                           | One week before the switchover day | Postponement. Decide how to shorten the working time, and do the rehearsal again            | Shop representative |
| The read-through check of all records in the copying sheets against the original notebooks is done                      | 2 days before the switchover day   | Postponement. Set a new switchover day after the read-through check is done                 | Shop representative |
| The notice of the temporary closure has been posted since one week before                                               | One week before the switchover day | Postponement. Set a new switchover day one week after the notice is posted                  | Shop representative |
| The shop representative, developer, peer reviewer, and family user representative are in the shop from T+0:00 to T+3:00 | The day before the switchover day  | Postponement. If the developer cannot come, always postpone, because there is no substitute | Shop representative |
| The final stocktaking is finished (GO1)                                                                                 | T-13:50 on the previous day        | Postponement. Continue business with the notebooks                                          | Shop representative |

## 6. Switchover decision points (GO/NO-GO)

The following table shows what must be met at each decision point to go on, and what to do if it is not met. By the end report (T+9:00), the decision maker copies the decision results and the invocation of the rollback to `decision` items in the project register, and the failures of the day and the remaining work to `issue` items.

| Decision point | Condition                                                                                                                                                                                                                                                         | Decision maker      | Handling on failure                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GO1            | By T-13:50, the current inventory of all products was counted, and the sheet was checked                                                                                                                                                                          | Shop representative | Postponement. Set a new switchover day, and continue business with the notebooks                                                    |
| GO2            | The discrepancies in the counts, outstanding credit balances, and inventory quantities are 0, and the differences in the sample comparison are 0 except for the tolerance (follow `dmd-index`). If this is not met, it is met in the renewed comparison by T+2:10 | Shop representative | Alternative procedure. Correct the discrepancies and import again (once at most). If the conditions are not met by T+2:10, postpone |
| GO3            | By T+2:30, one cash sale and one credit sale were recorded and could be canceled                                                                                                                                                                                  | Shop representative | Rollback. Do not use the imported data, and open with only the notebooks                                                            |
| GO4            | In the daily closing at T+7 days, the discrepancies in the sales amount and the total outstanding credit balance are 0 yen, or the reason for the discrepancy is in the discrepancy field of the daily closing                                                    | Shop representative | Postponement. Extend parallel recording, and continue with the notebooks as the authoritative source                                |

## 7. Rollback procedure

The rollback is invoked in either of the following cases.

- When GO3 fails
- When, during the period of parallel recording, the person responsible for the switchover decided on a rollback because of a failure of severity “High” in “Decisions on failure and escalation”

The recovery policy is to return to the old system, that is, to the state in which business is done with only the notebooks. Because the notebooks are the authoritative source during the period of parallel recording, no records are lost. The data imported into the system is kept without being erased, and when the switchover is done again, it is imported again with the full replacement in `dmd-index`.

The following table lists the steps of the rollback in the order they are performed, and shows the condition under which each step can be called done. The rollback is complete when the completion condition of the last step is met.

| Step | Work                                                                                                          | Performed by                   | Evidence                                                              | Completion condition                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1    | Write the invocation of the rollback and the reason in the contact group chat of the shop                     | Shop representative            | Message about the invocation in the chat                              | Everyone replied in the chat that they received it                                                                    |
| 2    | Close the sales screen on the tablet, and take the tablet away from the shop floor                            | Developer                      | Photo of the tablet taken away from the shop floor                    | It is no longer possible to record in the system in the shop                                                          |
| 3    | Copy the decision to invoke it to a `decision` item in the project register, and the cause to an `issue` item | Shop representative, developer | Records in both items                                                 | The conditions for doing it again and the setting of a new switchover day are written as open questions in both items |
| 4    | Record one cash sale and one credit sale in the notebooks as a trial                                          | Family user representative     | Trial records in the sales notebook and the regular customer notebook | The sale and the credit could be recorded with only the notebooks                                                     |

## 8. Decisions on failure and escalation

The SLO (service level objective) of the switchover day is “Business stops only for the temporary closure in the morning, and the shop opens at noon”. The following table shows, for each severity of failure, which of continuation, postponement, and rollback is chosen from the SLO deviation and the prospect of recovery.

| Severity | Decision criterion (SLO deviation and prospect of recovery)                                                                               | Response                                                                                                              | Decision maker                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| High     | Before opening: discrepancies in the comparison remain at T+2:10, and the work is not in time for the opening at noon                     | Postponement. Open at noon with only the notebooks                                                                    | Person responsible for the switchover |
| High     | Before opening: recording is impossible in the operation check, and there is no prospect that it will be fixed by T+2:30                  | Rollback                                                                                                              | Person responsible for the switchover |
| High     | After opening: sales cannot be recorded for more than 15 minutes, and there is no prospect that it will be fixed by the close of business | Rollback                                                                                                              | Person responsible for the switchover |
| Medium   | After opening: sales cannot be recorded, but there is a prospect that it will be fixed by the close of business                           | Continuation. Write the sales that cannot be recorded only in the notebook, and add them at the daily closing         | Person responsible for the switchover |
| Low      | Recording is possible, but there are unclear points of operation or the display is slow                                                   | Continuation. Write the time and operation in the shopkeeping memo, and pass it to the developer at the daily closing | Developer                             |

The contact path is as follows.

1. The person who noticed it (the shopkeeper or a person performing the work) writes what happened, the time, and the operation that stopped in the contact group chat of the shop.
2. The developer isolates the cause. If it cannot be isolated in 15 minutes, the developer consults the technical mentor.
3. The developer tells the person responsible for the switchover the severity and the prospect of recovery, and the person responsible for the switchover decides the response with the table above. When the chat cannot be used, use the landline of the shop.

## 9. Announcement (user notice, downtime notice)

The following table shows what visitors are told, when, and how, and what is left as evidence that they were told. Do not write internal contacts or work procedures in the announcement.

| Who is notified                  | Means                                       | Timing                                                         | Downtime and range of impact                                                                                                                                                                | Contact for inquiries | Evidence of delivery                                          |
| -------------------------------- | ------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------- |
| Visitors                         | Notice in the shop                          | From one week before the switchover day until the day          | Temporary closure from 9:00 to 12:00 on the switchover day. Business as usual from 12:00                                                                                                    | Counter in the shop   | Photo of the notice with the date of posting written on it    |
| Regular customers who use credit | Tell them orally when they come to the shop | From one week before the switchover day until the previous day | The hours of the temporary closure, and that outstanding credit balances do not change before and after the switchover. Checkout takes a little longer for one week from the switchover day | Counter in the shop   | Record sheet of the announcement with the date they were told |

Renewed announcement when the plan changes: When a postponement or rollback is decided, replace the notice within the same day, and write the new switchover day (if it is undecided, “We will let you know as soon as it is decided”). Keep a photo of the replaced notice as the evidence of delivery.

## 10. Related documents

Separate volumes: (this document only)

When a decision point, time, or step in this document changes, revise the following deliverables.

- `mip-index`: Authoritative source for the conditions of the decision points GO1 to GO4 and the rollback policy. If this document disagrees with it, treat `mip-index` as authoritative and correct this document.
- `dmd-index`: Methods of the import and comparison and the time required. Revise it when the times of steps 6 and 7 in “Work procedure checklist” change.
- `mtp-index`: Results of the migration rehearsal. The times from T+0:10 to T+2:30 are confirmed with these results.
- `otp-index`: Operation of parallel recording after opening and the contact for inquiries. Revise it when the severity of failures or the contact path changes.
