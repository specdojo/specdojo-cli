---
specdojo:
  id: specdojo:cop-sample
  type: operations
  status: draft
  rulebook: specdojo:cop-rulebook
  translated_from:
    locale: ja
    source_hash: 50905567b564682cad7b2cbe9cadc32113e90b3a47432c49105838e03650176e
    date: "2026-12-23"
---

# Cutover Plan: Import and Opening on the Switchover Day (Kinuya Candy Shop Sales Management System)

## 1. Overview (cutover-day)

This plan (`cop-cutover-day`) defines the procedure to finish the final stocktaking, import, comparison, and operation check between the close of business on the day before the switchover and the opening at noon on the day, and to start parallel recording on the shop tablet. The operation of parallel recording and the switch of the authoritative source (GO4 in `mip-index`) are out of scope, and are left to a separate plan for that target, linked from `cop-index`, and to `otp-index`.

## 2. Timeline of the day

The following table shows the order of the work relative to the close of business on the previous day (C) and the opening on the day (T, noon), and the completion condition and decision point at each time. The table in “Switchover decision points (GO/NO-GO)” is authoritative for the conditions of the decision points.

| Time (relative)     | Event                                                                 | Completion condition                                                                                                                       | Decision point |
| ------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| Previous day C+0m   | Close of business and closing of the sales notebook                   | A closing line is drawn under the entries of the day in the sales notebook and the credit field                                            | -              |
| Previous day C+10m  | Start of the final stocktaking                                        | The stocktaking sheet has rows for all products                                                                                            | -              |
| Previous day C+70m  | Completion of the final stocktaking                                   | The quantities of all products are written on the sheet, and the shop representative has put a confirmation seal on it                     | GO1            |
| Previous day C+75m  | Overwriting and read-through check of the outstanding credit balances | The 25 balances in the copying sheet are overwritten with the values of the last rows and marked as read through                           | -              |
| Previous day C+100m | End of the work of the previous day                                   | The copying sheet and the stocktaking sheet are put away in the locked drawer of the in-shop ledger storage shelf                          | -              |
| Day T-180m          | Start of work                                                         | The notice of the temporary closure is posted, and the shop tablet is charged to 80% or more                                               | -              |
| Day T-170m          | Import of the product ledger and current inventory                    | The number of loaded records is displayed in the import log                                                                                | -              |
| Day T-160m          | Comparison of the product ledger and current inventory                | The comparison sheets of the counts and inventory quantities are filled in                                                                 | -              |
| Day T-120m          | Import of the customer ledger and outstanding credit balances         | The number of loaded records is displayed in the import log                                                                                | -              |
| Day T-110m          | Comparison of the customer ledger and outstanding credit balances     | The comparison sheets of the counts, samples, and balances are filled in                                                                   | -              |
| Day T-75m           | Decision on the comparison results                                    | A decision is written in every row of the comparison sheets                                                                                | GO2            |
| Day T-75m onward    | Reserve slot for importing again (once at most)                       | The comparison sheets of the run in which the discrepancies were corrected are complete by T-50m (not used on a day without discrepancies) | -              |
| Day T-50m           | Operation check                                                       | One cash sale and one credit sale were recorded, and both could be canceled                                                                | -              |
| Day T-30m           | Decision on opening                                                   | The shop representative looked at the result of the operation check and decided                                                            | GO3            |
| Day T-5m            | Preparation for opening                                               | The notice of the temporary closure is removed, and the sales notebook and the tablet are placed side by side next to the register         | -              |
| Day T+0m            | Opening and start of parallel recording                               | The first sale is recorded in both the notebook and the system                                                                             | -              |
| Day T+60m           | Report that the work of the day is complete                           | It was confirmed with the family user representative that all sales in the first hour after opening are recorded in both                   | -              |

## 3. Work procedure checklist

The following table breaks each piece of work in the timeline down to who performs it and the evidence. Carry out the steps in the order of their numbers, and do not go on to the next step until the evidence of the previous step is complete.

| Step | Work                                                                                                                                                     | Performed by                                    | Evidence                                                                                  | Notes                                                                                            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1    | Draw a closing line under the entries of the day in the sales notebook and the credit field                                                              | Shop representative                             | Photo of the page with the closing line                                                   | No sales are accepted after this                                                                 |
| 2    | Count the current inventory of all products, and write it on the stocktaking sheet                                                                       | Shop representative, family user representative | Stocktaking sheet (with the confirmation seal of the shop representative)                 | The two divide the work by shelf, and the shop representative does the recounts                  |
| 3    | Overwrite the outstanding credit balances in the copying sheet with the values of the last rows, and read them through                                   | Developer, peer reviewer                        | Read-through marks in the copying sheet                                                   | Follow the migration procedure in `dmd-credit-data`                                              |
| 4    | Put the copying sheet and the stocktaking sheet away in the locked drawer of the in-shop ledger storage shelf                                            | Shop representative                             | Field for the end of the previous day in the migration work log                           | Do not take them out of the drawer until the import on the next day                              |
| 5    | Check the notice of the temporary closure and the charge of the tablet                                                                                   | Family user representative                      | Start time field in the migration work log                                                | If the charge is not enough, work while charging                                                 |
| 6    | Import the product ledger and current inventory, and compare the counts and inventory quantities                                                         | Developer                                       | Import log, comparison sheet of inventory quantities                                      | Write the `run_id` in the migration work log                                                     |
| 7    | Import the customer ledger and outstanding credit balances, and compare the counts, samples, and balances                                                | Developer, peer reviewer                        | Import log, comparison sheets of counts, samples, and balances                            | The peer reviewer does the read-through check of the comparison sheets                           |
| 8    | If there are discrepancies, correct the copying sheet, and import again with a different `run_id`                                                        | Developer                                       | Comparison sheets of the failed run and of the run imported again                         | Once at most. If it is not done in time for T-50m, do not go on to step 9                        |
| 9    | Record one cash sale and one credit sale, and cancel both                                                                                                | Shop representative, family user representative | Record field of the operation check (transaction numbers and results of the cancellation) | After canceling, also confirm that the outstanding credit balance returned to the original value |
| 10   | Remove the notice, open at noon, and record the first sale in the notebook and the system                                                                | Shop representative                             | Transaction number of the first sale and its row in the notebook                          | Follow `otp-index` for the operation of parallel recording                                       |
| 11   | Confirm that the sales in the first hour after opening are recorded in both the notebook and the system, and report that the work of the day is complete | Developer, family user representative           | Completion field in the migration work log                                                | Report completion orally to the shop representative                                              |

## 4. Owners / contact chain

The following table shows the owner of each role on the day and the means of contact.

| Role                                    | Owner                      | Contact                                | Notes                                                                                                                    |
| --------------------------------------- | -------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Decision maker (GO/NO-GO)               | Shop representative        | In the shop (in person)                | Also decides on postponement and rollback                                                                                |
| Running and recording the work          | Developer                  | In the shop (in person), group chat    | Writes the start and completion times of each piece of work in the migration work log, and files issues in issue tickets |
| Checking the comparison                 | Peer reviewer              | In the shop (in person)                | Passes the results of the read-through check of the comparison sheets to the developer                                   |
| Preparation of the shop and shopkeeping | Family user representative | In the shop (in person), group chat    | Does the shopkeeping with parallel recording after opening                                                               |
| Escalation contact                      | Technical mentor           | Group chat for contact within the shop | When the developer cannot isolate the cause of an import failure or a problem with the device in 15 minutes              |
| Contact for consultation on operations  | Shop operations advisor    | Group chat                             | Receives difficulties in the handoff between shopkeepers after opening                                                   |

- Report progress orally to the shop representative in the shop. When you tell the decision results and progress to roles outside the shop, use the group chat for contact within the shop.
- Record the decision results in a decision ticket with `PO`, the Role code of the shop representative, who is the decision maker.
- Record issues and unresolved matters in issue tickets with the Role code of the person who responds (`DEV` for the developer, `QE` for the peer reviewer).
- Do not write personal phone numbers or email addresses as contacts. The shop representative decides the participants of the group chat by the previous day.

## 5. Execution conditions (conditions to complete in advance)

The following table shows the conditions that must be in place by the close of business on the previous day, and the handling when they are not. If even one is not met, the shop representative decides between postponement and an alternative procedure at the close of business on the previous day.

| Condition to complete in advance                                                                                            | How to check                                                                        | Handling when not met                                                                                         | Decision maker      |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- |
| In the migration rehearsal, it was confirmed that the import and comparison finish by T-50m                                 | Pass or fail of the rehearsal results in `mtp-index`                                | Postponement. Do the rehearsal again, and then set a new switchover day                                       | Shop representative |
| The read-through check of all records in the copying sheets (products and customers) against the original notebooks is done | Read-through marks in the copying sheets                                            | Postponement. Read through the rest, and then set a new switchover day                                        | Shop representative |
| The notice of the temporary closure has been posted in the shop since one week before the switchover day                    | Photo of the notice and the date of posting (migration work log)                    | Postponement. Do not use a switchover day with a notice period of less than one week                          | Shop representative |
| No delivery from a supplier arrives in the morning of the switchover day                                                    | Record of confirming the delivery date and time with the order desk of the supplier | Alternative procedure. Count the delivered goods after opening, and add them to the inventory by manual input | Shop representative |
| The developer has checked the screen lock of the shop tablet and the operation of the import screen                         | Field for the check on the previous day in the migration work log                   | Postponement. Isolate the cause of the problem with the device together with the technical mentor             | Shop representative |

## 6. Switchover decision points (GO/NO-GO)

The following table shows the conditions and decision maker of each decision point, and the handling when the conditions are not met. If even one condition is not met, the decision is NO-GO, and you go on to the handling on failure in the table.

| Decision point | Condition                                                                                                                                                                                                                                                         | Decision maker      | Handling on failure                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GO1            | By C+70m on the previous day, the quantities of all products are filled in on the stocktaking sheet, and there are 0 blanks                                                                                                                                       | Shop representative | Postponement. Put off the switchover day, and continue business with the notebooks                                        |
| GO2            | In the comparison sheets, there are 0 discrepancies in the counts of products and customers, the inventory quantities of all products match the stocktaking sheet, and the discrepancies in the outstanding credit balances, per customer and in total, are 0 yen | Shop representative | Alternative procedure. Correct the discrepancies and import again (once at most). If they do not match by T-50m, postpone |
| GO3            | In the record field of the operation check, one cash sale and one credit sale are recorded with their transaction numbers, and the outstanding credit balance after the cancellation is the same as the value before it                                           | Shop representative | Rollback. Do not use the imported data, and open at noon with only the notebooks                                          |

## 7. Rollback procedure

The rollback is invoked when GO3 is NO-GO, and when, after opening, an event of severity “High” in “Decisions on failure and escalation” occurs (sales cannot be recorded for more than 15 minutes and there is no prospect that it will be fixed by the close of business, or an outstanding credit balance changed after the import). Because the notebooks are the authoritative source during the period of parallel recording, the recovery policy is “Stop using the system, and continue business with only the notebooks”. The imported data is not erased, and is replaced entirely by the import on the next switchover day.

The following table shows the steps of the rollback, and the conditions under which each can be judged as finished.

| Step | Content                                                                                         | Performed by               | Evidence                                                                                | Completion condition                                                                                    |
| ---- | ----------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1    | The shop representative decides on the rollback, and tells everyone in the group chat           | Shop representative        | Decision ticket (decision point and event)                                              | Everyone replied that they received it                                                                  |
| 2    | Close the sales screen, and take the tablet away from beside the register                       | Family user representative | Rollback field in the migration work log                                                | The shopkeeper no longer records on the tablet                                                          |
| 3    | If there are sales recorded only in the system after opening, copy them into the sales notebook | Developer                  | Table that maps the transaction numbers of the copied sales to the rows in the notebook | There are 0 sales that are in the system but not in the notebook                                        |
| 4    | Confirm that the import files and logs remain in `migration/<run_id>/`                          | Developer                  | Photo of the list of the folder                                                         | The records with which the same problem can be investigated before the next switchover day are complete |
| 5    | File the events that occurred and their likely causes in issue tickets                          | Developer                  | Issue ticket                                                                            | The open questions for setting the next switchover day are all in the ticket                            |

## 8. Decisions on failure and escalation

Follow `cop-index` for the severity categories. The following table applies those categories to the events that occur in the work of this document, and shows the criteria for the decisions and the contact path. The prospect of recovery is judged from the result of the developer isolating the cause for 15 minutes, and if no prospect can be established, the event is treated as one severity level higher.

| Severity | Decision criterion                                                                                                                  | Judging the prospect of recovery                                                                                                                                                                  | Contact path                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| High     | After opening, sales cannot be recorded for more than 15 minutes, or an outstanding credit balance changed after the import         | For the recording of sales, roll back if there is no prospect that it will be fixed by the close of business; for a change in an outstanding credit balance, roll back regardless of the prospect | Developer → shop representative (in person) → technical mentor (group chat) |
| High     | The work before opening is 15 minutes or more behind schedule, and the operation check is not expected to start at T-50m            | Postpone if there is no prospect of catching up by T-50m                                                                                                                                          | Developer → shop representative (in person)                                 |
| Low      | Events in which sales can continue by recording in the notebook, such as points of operation that are unclear and printing problems | Fix it by the daily closing after the close of business                                                                                                                                           | Shopkeeper → developer (group chat)                                         |

## 9. Announcement (user notice / downtime notice)

The following table shows the content and timing of the announcements to visitors and related parties. Write in an announcement only the information that users need to decide on coming to the shop, and do not write the work procedure.

| Who is notified                                      | Means                                          | Timing                                                           | Content                                                                                                                                                 | Evidence                                                   |
| ---------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Visitors                                             | Notice in the shop                             | From one week before the switchover day until noon on the day    | “On [date] (the switchover day), we are closed in the morning and open from noon. Please direct inquiries to the shop”                                  | Photo of the notice (migration work log)                   |
| Regular customers with an outstanding credit balance | Tell them orally when they come to the shop    | When they come to the shop in the week before the switchover day | The closure in the morning, and that outstanding credit balances do not change before and after the switchover. That inquiries are accepted in the shop | Marks in the regular customer notebook that they were told |
| Suppliers                                            | Tell the order desk the delivery date and time | One week before the switchover day                               | That deliveries must be made in the afternoon, because they cannot be received in the morning of the switchover day                                     | Record of the contact with the supplier                    |

- Even after a rollback, the shop opens at noon and sells with the notebooks. Follow `cop-index` for the renewed announcement after a decision to postpone or roll back.

## 10. Related documents

- `cop-index`: Entry point of the cutover plan (the common decision framework, and the navigation links to the plans by target, including this document)
- `mip-index`: Migration plan (success conditions, minimum conditions for GO/NO-GO, premises of the temporary closure)
- `mtp-index`: Migration rehearsal plan (measurement of the working time and pass or fail of the comparison)
- `dmd-index`, `dmd-credit-data`: Data migration design (procedure of the import, `run_id`, method of the comparison and time required)
- `otp-index`: Operations transition plan (operation of parallel recording after opening and the contact for inquiries)
