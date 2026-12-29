---
specdojo:
  id: specdojo:otp-sample
  type: operations
  status: draft
  rulebook: specdojo:otp-rulebook
  based_on:
    - specdojo:otp-index-sample
    - specdojo:mip-index-sample
  translated_from:
    locale: ja
    source_hash: 4ae148d17de0ebd9f8f68578b19096be8c823a30e8a56c6e15cd5343b9cb0ad5
    date: "2026-12-28"
---

# Operations Transition Plan: Hypercare Duty Roster and Inquiry Record (Kinuya Candy Shop Sales Management System)

## 1. Overview (hypercare)

This document defines the daily duty roster for the hypercare period (which follows `otp-index`) and how to keep the inquiry record (`otp-hypercare`). The purpose is that the family user representative can keep recording sales, inventory, and credit even while the shop representative is not in the shop. The scope is shopkeeping, the daily closing, and the response to inquiries, all using the one shop tablet of the single shop; the shop representative, family user representative, developer, and shop operations advisor are involved. The procedure for the morning of the switchover day is left to `cop-cutover-day`, and the common policy on the period, response targets, priority classification, and closing conditions to `otp-index`; this document describes only the additions and differences specific to the duty roster and the inquiry record.

_ASSUMPTION_: The developer can come to the shop on weekdays from 16:00, and on days off. Inquiries during the day on weekdays are received by the shopkeeper alone, who contacts the developer in the group chat.

## 2. Monitoring/alerts

The monitoring targets in `otp-index` are used as they are. The following table shows the monitoring targets that this document adds for the duty roster and the inquiry record, and the first move on noticing something.

| Monitoring target                                      | Indicator/threshold                                                                             | Notification destination                                                                          | Initial action rule                                                                                                                                                                                                                                     | Notes                                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Gaps in the duty roster                                | There is at least 1 time slot with an empty shopkeeper field for the next business day          | From the shopkeeper who looked at the duty roster at the daily closing to the shop representative | The shop representative fills it after the close of business of the day. If it cannot be filled, the shop representative decides whether to shorten business hours by closing during that time slot, and puts up a notice in the shop                   | Look at the duty roster for the next business day at every daily closing     |
| Unresolved inquiries                                   | 1 inquiry whose answer field is still empty more than 2 business days after acceptance          | From the shopkeeper who looked at the inquiry record at the daily closing to the developer        | The developer fills in the answer field before opening on the next business day. If that is not possible, the developer consults the technical mentor, and writes in the answer field that this was done and the expected date of the answer            | Follow `otp-index` for the deadline of each priority                         |
| Omissions in adding the shopkeeping memo to the system | At the daily closing, 1 or more lines of the shopkeeping memo have no mark that they were added | The shopkeeper who does the daily closing                                                         | Add them to the system after the close of business on the same day, and mark them. Write lines whose sales amount or customer is not known in the inquiry record as P2, and the shop representative checks them before opening on the next business day | The shopkeeping memo is used during incidents and while the battery is empty |

## 3. Backup/restore

- Frequency, storage location, and retention period: Follow `otp-index`. The nightly backup does not cover the duty roster and the inquiry record, which are on paper. _UNDECIDED_: Where to keep copies of the duty roster and the inquiry record. The shop representative decides it because they contain the names of customers, and until it is decided, no copies are made and only the originals are kept.
- Person responsible for restores, and the decision: Following `otp-index`, the developer restores the data, and the shop representative decides which day to return to. Follow `opr-backup-restore` for the procedure.
- Completion criterion of a restore: The match of the counts and balances in `otp-index` is a premise. In addition, match the shopkeeping memo lines marked as added since the day returned to against the sales in the system, and the restore is complete when all of them match. Leave lines that do not match in the inquiry record as P2, and the shop representative checks them before opening on the next business day.
- RTO/RPO: _ASSUMPTION_: Return to the point of the daily closing of the previous day (RPO), and reach a state in which sales can be recorded before opening on the next business day (RTO). The entries of the day from before the incident are a tolerated loss, and only what was written in the notebooks or the shopkeeping memo from immediately after noticing the incident is copied into the system.

## 4. Permission/account migration

Follow `otp-index` for issuing accounts and for the permissions of each role. The following table shows how where to record and the permissions to record change at the switch of the authoritative source.

| Role                       | The 1 week of parallel recording                                                                           | After the switch of the authoritative source (during hypercare)                                                 | Difference                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Shop representative        | Records in both the notebooks and the system, and can write in all fields of the inquiry record            | Records in the system. Writes in the notebooks only during a P1 incident                                        | Stops daily recording in the notebooks                                                |
| Family user representative | Records in both the notebooks and the system, and can write in the acceptance fields of the inquiry record | Records in the system. On days of shopkeeping alone, can also write in the priority field of the inquiry record | Can now assign a priority when shopkeeping alone                                      |
| Developer                  | Attends the daily closing with the maintenance account, and fills in the answer field                      | The same. After the hypercare end report, does not fill in the answer field, and inquiries go to `opr-support`  | Steps down from answering inquiries when hypercare ends                               |
| Shop operations advisor    | Has no account. Reads the inquiry record at the weekend                                                    | The same                                                                                                        | No change. Receives difficulties by asking about them, not through the inquiry record |

- Migration timing: After the close of business on the day of the switch of the authoritative source (GO4 in `mip-index`), where to record and the permissions switch at the point when the shop representative has decided on the switch of the authoritative source. Sales until the close of business of that day are recorded in both the notebooks and the system, as in parallel recording.
- Verification method: Before opening on the business day after the switch of the authoritative source, the family user representative writes one trial line in the inquiry record and assigns a priority, and the shop representative reads it and strikes it out. It passes when the shop representative and the family user representative each could record one cash sale in the system and cancel it; if even one fails, contact the developer before opening.

## 5. Changes to operations procedures

The following table shows the procedures for shopkeeping and inquiries that change during hypercare, as old, new, and what changes for whom.

| Procedure                           | Old                                                                            | New                                                                                                                                                            | Reason for the change                                                                           | Impact                                                                                                                                               | Reference                                      |
| ----------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Assignment of shopkeeping           | The shop representative asks orally, depending on the circumstances of the day | Check the duty roster of the next business day at the daily closing, and the shop representative fills the gaps                                                | To find on the previous day that there is no shopkeeper while the shop representative is absent | The family user representative writes the time they can come in the duty roster by the daily closing after the close of business on the previous day | “Initial reinforced staffing” in this document |
| Acceptance of inquiries             | The shopkeeper remembers what was heard, and passes it on orally               | Give it an acceptance number and write it in one line of the inquiry record, and check at the daily closing whether there is an answer                         | To find missing answers daily, without relying on the memory of the shop representative         | The shopkeeper writes one line each time an inquiry is received. The developer fills in the answer field at the daily closing                        | `opr-support`                                  |
| Handoff when the shopkeeper changes | Tell orally what was sold and who bought on credit                             | In addition to checking the screens in `opr-shift-handover`, write the time of the change in the duty roster, and tell the numbers of the unanswered inquiries | To keep the inquiries of the previous shopkeeper from being left hanging after the change       | Opening the duty roster and the inquiry record at each change takes about 1 minute more                                                              | `opr-shift-handover`                           |

## 6. Contact for inquiries/first response

- Contact point, reception hours, and channel: Following `otp-index`, the shopkeeper receives inquiries in the shop during business hours, and they are received in the contact group chat of the shop after the close of business and on non-business days. Whichever way one is received, write one line in the inquiry record.
- Priority classification: Follow `otp-index`; there are no differences.
- Range of the first response: The shopkeeper answers only questions about an operation whose answer is written in the “Frequently asked inquiries” field of the inquiry record. For all others, the shopkeeper only accepts them, and passes them to the developer after the close of business and to the shop representative during business hours. `otp-index` places the first response during business hours with the shop representative, but the range that the shopkeeper answers is added so that customers are not kept waiting by questions about an operation even while the shop representative is absent.
- Escalation condition: In the following cases, the shopkeeper passes the inquiry on without stopping at the first response.
  - For P1, pass it immediately to the escalation contact in `otp-index`. For P2, pass it immediately to the person who handles the first response, and from there on follow the escalation condition in `otp-index`.
  - Even for P3, when it concerns the amount of an outstanding credit balance or the contact details of a customer, the shopkeeper does not answer, and passes it to the shop representative.
  - For whom to pass unresolved inquiries more than 2 business days after acceptance to, follow the unresolved inquiries in “Monitoring/alerts”.

The following table shows what to write in one line of the inquiry record, and how.

| Record item                 | How to write it                                                                                     | Example                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Acceptance number           | A serial number through the whole period. Do not leave gaps; strike out mistakes and keep them      | 0012                                                                           |
| Date and time of acceptance | Month, day, and time                                                                                | 2 days after the switch of the authoritative source, 15:40                     |
| Shopkeeper who received it  | Role name                                                                                           | Family user representative                                                     |
| Content                     | Write what happened and the operation that stopped in one sentence                                  | The balance does not appear when searching for a customer on the credit screen |
| Priority                    | P1 to P3 in `otp-index`                                                                             | P2                                                                             |
| Answer                      | Role that answered and date, and what was answered or fixed                                         | Developer, the next day; resolved by correcting the kana used for the search   |
| Date of resolution          | The day on which the answer was given to the person who made the inquiry. Leave it empty until then | 3 days after the switch of the authoritative source                            |

## 7. Incident response flow

Follow `otp-index` for the flow of decision, contact, recovery, and reporting, and for the chain of command. This document adds the decisions for when P1 occurs during the day on a weekday, while the developer is not in the shop. The following table shows, for each criterion for deciding whether to escalate, to whom to escalate and what to decide.

| Decision criterion   | Condition                                                                                                    | Escalation contact  | What to decide                                                                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Severity             | P1 occurred before 16:00 on a weekday                                                                        | Shop representative | Whether to continue business with only the notebooks until the developer comes, or to close the shop for the day                                                                                                                     |
| Range of impact      | Neither sales nor credit can be recorded                                                                     | Shop representative | Whether to decline credit sales and do only cash sales. If they are declined, put up a notice in the shop                                                                                                                            |
| Prospect of recovery | The developer cannot give a prospect of recovery by the daily closing after the close of business of the day | Technical mentor    | How to proceed with isolating the cause, and what to propose to the shop representative on whether to return to the backup of the previous day                                                                                       |
| Prospect of recovery | It does not return to a state in which sales can be recorded before opening on the next business day         | Shop representative | For how many days to continue business with only the notebooks. Count the days on which it continued as business days on which recording did not continue, in the continuation of recording in the closing conditions of `otp-index` |

For reporting, in addition to the report stage in `otp-index`, the developer writes the content and time of the incident and the number of added records in the inquiry record as P1, and the shop representative reads it and writes the date of resolution.

## 8. Initial reinforced staffing (period, duty roster, response targets)

Follow `otp-index` for the period and response targets. The following table shows how the duty roster is made up in each period, and the differences from the response targets in `otp-index`.

| Period                                                                 | Team structure (on duty/time slot)                                                                                                                                                     | Response target                                                                                                                                 | Decision maker      | Notes                                                                                                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The 1 week of parallel recording                                       | From opening to the close of business, 2 people, the shop representative and the family user representative. The developer attends the daily closing after the close of business       | Follow `otp-index`                                                                                                                              | Shop representative | Make 1 hour or more every day in which the family user representative operates alone                                                                                  |
| The first 3 business days from the switch of the authoritative source  | 1 shopkeeper from opening to 16:00; 1 shopkeeper and the developer from 16:00 to the close of business. The developer attends the daily closing after the close of business            | P3 is also answered by the daily closing after the close of business of the same day (the response targets in `otp-index` cover only P1 and P2) | Shop representative | Reason for overriding: so that doubts about operations are not carried over to the next day in the first few days, when it is not possible to return to the notebooks |
| From the 4th business day after the switch of the authoritative source | 1 shopkeeper. The developer attends the daily closing after the close of business, and at the weekend the shop operations advisor reads the inquiry record and asks about difficulties | Follow `otp-index`                                                                                                                              | Shop representative | The shop representative decides on the end and on an extension with “Conditions for closing after the migration is complete”                                          |

The duty roster has one line per business day, and the shopkeeper and attendance for each time slot are written as role names. The following table is an example entry for the 2 business days immediately after the switch of the authoritative source.

| Day                                                           | Opening to 16:00           | 16:00 to the close of business         | Daily closing after the close of business | Time of the change |
| ------------------------------------------------------------- | -------------------------- | -------------------------------------- | ----------------------------------------- | ------------------ |
| The business day after the switch of the authoritative source | Shop representative        | Family user representative + developer | Family user representative + developer    | 16:05              |
| 2 days after the switch of the authoritative source           | Family user representative | Shop representative + developer        | Shop representative + developer           | 16:10              |

## 9. Stop/reference policy for the old system

- When it is stopped: Following `otp-index`, stop writing in the notebooks after the close of business on the day of the switch of the authoritative source.
- Whether and for how long it can be referred to: Only the shop representative refers to the old notebooks, and writes “Referred to the old notebooks” in the answer field of the inquiry record. The period in which they can be referred to is _UNDECIDED_: it is aligned with the retention period that the shop representative decides in `dmd-index`. The shop representative decides this retention period by the closing decision of hypercare.
- Data retention and archive: Put the originals of the duty roster and the inquiry record away in the locked drawer of the in-shop ledger storage shelf together with the hypercare end report. Because they contain names of customers, the shop representative shreds and discards the originals after the retention period has passed, as with the old notebooks.
- Contact for inquiries after it is stopped: For inquiries about past outstanding credit balances and sales, the shopkeeper receives them and writes them in the inquiry record, and the shop representative looks at the old notebooks and answers.

## 10. Conditions for closing after the migration is complete

The closing conditions and the assessment date in `otp-index` are not changed. The discrepancies in the daily closing and the continuation of recording are measured with the daily closing records, as in `otp-index`. The following table shows how to measure the conditions that are measured with the inquiry record, and the conditions that this document adds.

| Completion condition                                                             | Assessment value                                                                                                                                           | Measurement method                                                                                               |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| There are no P1 incidents                                                        | Follow `otp-index`                                                                                                                                         | Count the lines with priority P1 in the inquiry record from the day of the switch of the authoritative source on |
| There is no P3 with the same content                                             | Follow `otp-index`                                                                                                                                         | Count the P3 lines of the last 1 week in the inquiry record, grouped by content                                  |
| There are no unresolved inquiries (added in this document)                       | 0 lines with an empty date of resolution. If any are left, their handoff destination is decided                                                            | Look at the date of resolution field of the inquiry record after the close of business on the assessment date    |
| Shopkeeping is possible without the shop representative (added in this document) | In the last 1 week, there are 2 or more business days on which the family user representative did the shopkeeping alone, and P1 and P2 are 0 on those days | Match the duty roster against the inquiry record of the same days                                                |

Following `otp-index`, the shop representative decides on closing. The final report is the hypercare end report in `otp-index`, and this document passes to it the number of inquiries (by priority), the actual results of the duty roster (the number of days on which the family user representative did the shopkeeping alone), and the unresolved inquiries and their handoff destinations.

## 11. Related documents

- `otp-index`: Operations transition plan (common policy on the period, response targets, priority classification, and closing conditions)
- `mip-index`: Migration plan (GO4 for the switch of the authoritative source, and the hypercare policy)
- `cop-cutover-day`: Cutover plan (procedure for the import and opening on the switchover day)
- `dmd-index`: Data migration design (retention period of the old notebooks)
- `opr-support`: Operations procedure (first response to inquiries after closing)
- `opr-shift-handover`: Operations procedure (handoff between shopkeepers)
- `opr-backup-restore`: Operations procedure (backup check and restore)
