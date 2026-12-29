---
specdojo:
  id: specdojo:otp-index-sample
  type: operations
  status: draft
  rulebook: specdojo:otp-index-rulebook
  based_on:
    - specdojo:mip-index-sample
    - specdojo:cop-index-sample
  translated_from:
    locale: ja
    source_hash: d1d46d4d2f5e736f17936c207e9d2bc546840656ff697ad377f1eb367decab1d
    date: "2026-12-28"
---

# Operations Transition Plan: Overview (Kinuya Candy Shop Sales Management System)

## 1. Overview (index)

This document defines the common policy for switching to operations in which sales, inventory, and credit are recorded on the one shop tablet of Kinuya Candy Shop. The state aimed for is that the shop representative and the family user representative can run the shop with only the records in the system. The scope of application is over-the-counter sales, credit sales, credit settlement, inventory check, and daily closing of the single shop, and the period is from the start of parallel recording at noon on the switchover day until the closing conditions are met. The daily duty roster for the hypercare period and how inquiries are recorded are placed in `otp-hypercare`.

## 2. Monitoring/alerts

The following table shows, for each target watched after the switchover, what must be exceeded before someone is told, who is told, and what to do first.

| Monitoring target                  | Indicator/threshold                                                                          | Notification destination                                                       | Initial action rule                                                                                                                                               | Notes                                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Discrepancies in the daily closing | The discrepancy in the sales amount or the total outstanding credit balance is 1 yen or more | The shopkeeper and the shop representative, on the screen of the daily closing | Write the reason for the discrepancy in the daily closing record after the close of business of the day. If the reason is not known, contact the developer        | During the period of parallel recording, assess it by matching against the notebooks                 |
| Missed entries of sales            | There is 1 or more sale written in the shopkeeping memo as “not recorded in the system”      | Shop representative                                                            | Add it to the system before the daily closing, and write the number of added records in the daily closing record                                                  | After the switch of the authoritative source, sales written in the notebooks count as missed entries |
| Battery of the device              | Less than 20% remaining                                                                      | The shopkeeper, by the warning on the screen                                   | Return it to the charging stand in the shop, and then continue sales. Write the sales made while it cannot be charged in the shopkeeping memo, and add them later | _ASSUMPTION_: The threshold is aligned with the initial setting of the device                        |
| Daily backup                       | 1 failure of the nightly backup                                                              | The developer, in the contact group chat of the shop                           | The developer takes the backup again before opening on the next business day, and writes in the group chat that it succeeded                                      | If it fails 2 days in a row, report to the shop representative                                       |
| Slow response of the screen        | _UNDECIDED_: How many seconds must be exceeded to regard it as slow                          | Shop representative                                                            | Write the operation that felt slow and the time in the shopkeeping memo, and pass it to the developer at the daily closing                                        | The shop representative decides the threshold after seeing how the first week of hypercare goes      |

## 3. Backup/restore

- Frequency: Every day, after the daily closing that follows the close of business, the nightly backup takes all data of sales, inventory, customers, and outstanding credit balances once.
- Storage location: The hosting environment.
- Retention period: _UNDECIDED_: Align it with the retention period of backups in `opd-index`. Until it is decided, do not delete any generation.
- Person responsible for restores: The developer performs the restore, and the shop representative decides whether to restore and the state of which day to return to. The procedure for returning is placed in `opr-backup-restore`.
- Verification of restores: Once within the first week of hypercare, the developer restores the backup of the previous day to the verification environment. It passes if the number of products, the number of customers, and the total outstanding credit balance match the daily closing record of the previous day. If they do not match, correct the backup method, and check it once more the following week.

## 4. Permission/account migration

Anyone could write in any field of the notebooks, but in the system the operations possible are separated by role. The following table shows how what each role can do changes between the old (notebooks) and the new (system).

| Role                       | Old (notebooks)                     | New (system account)                                                                                                                                                         | Difference                                                                                                                             |
| -------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative        | Can write in and correct all fields | In addition to sales, credit, settlement, inventory check, and daily closing: changes to selling prices and credit limits, and correction of records after the daily closing | Changes to selling prices and credit limits, and corrections after the daily closing, become possible only for the shop representative |
| Family user representative | Can write in and correct all fields | Sales, credit sales, credit settlement, inventory check, and daily closing, and cancellation of sales and credit sales of the same day before the daily closing              | Changes to selling prices and credit limits, and corrections after the daily closing, are no longer possible                           |
| Developer                  | Does not write in them              | Backup and restore, and isolation of problems with the device. Cannot record sales and credit                                                                                | A maintenance account is newly added                                                                                                   |

- Migration timing: In the morning of the switchover day (during the temporary closure), issue the accounts and set the permissions before the copying sheets are imported.
- Verification method: In the operation check after the import, record one cash sale and one credit sale with each of the accounts of the shop representative and the family user representative. Next, try to change a selling price with the account of the family user representative, and confirm that it is refused. It passes when all permitted operations succeed and all operations that must be refused are refused. If even one differs, correct the settings before the opening at noon.

## 5. Changes to operations procedures

The following table shows, for each daily procedure that changes with the switchover, the old, the new, the reason for the change, the impact, and where the new procedure is placed.

| Procedure                        | Old                                                                           | New                                                                                                                     | Reason for the change                                                                | Impact                                                                                        | Reference            |
| -------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------- |
| Recording over-the-counter sales | Write the product name and amount in the sales notebook                       | Select the product on the sales screen, and finalize the checkout                                                       | To eliminate missed entries, and aggregate sales daily                               | The shopkeeper operates the screen at every checkout                                          | `opr-sales`          |
| Checking credit                  | Look for the credit field in the regular customer notebook and read it        | Search for the customer on the credit screen, and look at the balance                                                   | To check the outstanding credit balance within 1 minute                              | Writing in the regular customer notebook stops after the switch of the authoritative source   | `opr-credit`         |
| Daily closing                    | Total the sales in the notebook with a calculator after the close of business | Check the sales amount and the total outstanding credit balance on the daily closing screen after the close of business | To find discrepancies on the same day                                                | During the period of parallel recording, matching against the total in the notebooks is added | `opr-daily-closing`  |
| Handoff between shopkeepers      | Tell orally “what was sold today” and “who bought on credit”                  | Before the handoff, open the inventory screen and the credit screen, and tell it while looking at the same screens      | So that shopkeepers other than the shop representative check with the same procedure | The family user representative learns how to read the inventory screen and the credit screen  | `opr-shift-handover` |

## 6. Contact for inquiries/first response

- Reception hours and channel: During business hours, the shopkeeper receives inquiries directly in the shop, and tells the shop representative. After the close of business and on non-business days, they are received in the contact group chat of the shop.
- First response: The shop representative receives them during business hours, and the developer after the close of business; they explain unclear points of operation and accept errors in the records. The shopkeeper cancels and re-records errors of the same day before the daily closing, and only the shop representative makes corrections after the daily closing.
- Priority classification: The following table shows how inquiries and problems are classified, and by when and to whom they are escalated. This classification is used from the start of parallel recording until closing, and is switched to the priorities in `opd-index` after closing.

| Priority | Criterion for the classification                                            | Example                                                                    | Escalation condition                                                                                          | Escalation contact             |
| -------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| P1       | Sales or credit cannot be recorded                                          | The sales screen does not open, or the checkout cannot be finalized        | When it occurs, the shopkeeper switches to recording in the notebooks, and contacts the developer immediately | Developer, shop representative |
| P2       | Recording is possible, but the recorded content is wrong                    | The outstanding credit balance does not match what a regular customer says | The shop representative cannot correct it by the daily closing of the day                                     | Developer                      |
| P3       | The recorded content is correct, but how to perform an operation is unclear | How to find a product on the inventory screen is not known                 | The same inquiry comes on 3 consecutive business days                                                         | Shop operations advisor        |

## 7. Incident response flow

The shop representative takes command, and decides whether to continue business or to return to business with only the notebooks. The developer is in charge of isolation and recovery, and consults the technical mentor about problems the developer cannot fix alone. The following table shows, for each stage from the occurrence of a P1 incident to the report, who must do what to go on to the next stage.

| Stage    | What to do                                                                                                                                          | Role in charge                                                                                    | Condition for going on                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Decision | Look at the state of the screen, judge that it is P1, and switch the recording of sales to the notebooks                                            | Shopkeeper                                                                                        | Sales are being accepted with the notebooks                                                     |
| Contact  | Tell the developer and the shop representative what happened, the time, and the operation that stopped, in the contact group chat of the shop       | Shopkeeper                                                                                        | The developer wrote in the group chat that it was received                                      |
| Recovery | Isolate the cause and fix it. If data is corrupted, return to the backup of the day decided by the shop representative                              | Developer (recovery), shopkeeper or shop representative (check of recording)                      | The shopkeeper or the shop representative could record and cancel one sale and one credit entry |
| Report   | Add the sales written in the notebooks during the incident to the system, and write the cause and recurrence prevention in the daily closing record | Shopkeeper or shop representative (adding the sales), developer (cause and recurrence prevention) | The shop representative read the report, and decided to return to normal recording              |

## 8. Initial reinforced staffing (period, duty roster, response targets)

As in `mip-index`, hypercare is 2 weeks from the switch of the authoritative source, and the 1 week of parallel recording before it is also handled in the same table of the team structure. The following table shows, for each period, who is at the shop when, how quickly they respond, and who decides on the end.

| Period                                              | Team structure (on duty/time slot)                                                                                                                                                   | Response target                                                                                                | Decision maker      | Notes                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------- |
| The 1 week of parallel recording                    | During business hours, 2 people, the shop representative and the family user representative, do the shopkeeping. The developer attends the daily closing after the close of business | For P1, after being contacted, the developer does the first isolation by the close of business of the same day | Shop representative | Follow GO4 in `mip-index` for the decision on the switch of the authoritative source    |
| 2 weeks from the switch of the authoritative source | During business hours, 1 shopkeeper. The developer attends the daily closing after the close of business, and at the weekend the shop operations advisor asks about difficulties     | For both P1 and P2, the developer responds by the daily closing after the close of business of the same day    | Shop representative | The shop representative decides on an extension when the closing conditions are not met |

## 9. Stop/reference policy for the old system

- When it is stopped: Stop writing in the sales notebook and the regular customer notebook after the close of business on the day of the switch of the authoritative source. Only during a P1 incident, use recording in the notebooks as the alternative procedure.
- Whether and for how long it can be referred to: Place the old notebooks on the in-shop ledger storage shelf, and the shop representative refers to them when there is an inquiry about outstanding credit balances or past sales. The period in which they can be referred to is _UNDECIDED_: it is aligned with the retention period defined in `dmd-index`.
- Archive policy: Because old notebooks contain names and contact details of customers, the shop representative shreds and discards them after the retention period has passed. The copying sheets are shredded after the switch of the authoritative source, following `mip-index`.

## 10. Conditions for closing after the migration is complete

The operations transition may be ended when all of the following conditions are met.

- After the switch of the authoritative source, P1 incidents have stayed at 0 for 14 days.
- On all business days after the switch of the authoritative source, the discrepancies without a known reason in the daily closing are 0 yen.
- In the 2 weeks after the switch of the authoritative source, recording of sales, inventory, and credit continues on 90% or more of the business days.
- P3 inquiries with the same content are 0 in the last 1 week.

After the close of business on the day 2 weeks after the switch of the authoritative source, the shop representative makes the closing decision by looking at the daily closing records and the records of hypercare inquiries. If any condition is not met, extend hypercare by 1 week, and make the same decision again. The final report is a 1-page hypercare end report, which summarizes the number of incidents and inquiries during the period, the trend of the discrepancies in the daily closing, and the remaining issues and their next owner. With this report, hand off to the operation of `opr-index`.

## 11. Related documents

- `otp-hypercare`: Duty roster for the hypercare period and how inquiries are recorded
- `mip-index`: Migration plan (parallel recording, the decision point for the switch of the authoritative source, and the hypercare policy)
- `cop-index`, `cop-cutover-day`: Cutover plan (decision points of the switchover day, and the procedure for the import and operation check in the morning)
- `dmd-index`: Data migration design (retention period of the old notebooks)
- `opd-index`: Operations policy (retention period of backups, and priorities after closing)
- `opr-index`: Operations procedure (authoritative source for the daily procedures after closing)
- `opr-sales`: Procedure for recording over-the-counter sales
- `opr-credit`: Procedure for checking outstanding credit balances
- `opr-daily-closing`: Procedure for the daily closing
- `opr-shift-handover`: Procedure for the handoff between shopkeepers
- `opr-backup-restore`: Procedure for the backup check and restore
