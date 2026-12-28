---
specdojo:
  id: specdojo:mip-index-sample
  type: project
  status: draft
  rulebook: specdojo:mip-index-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 23ef0bb291be9fd452cfca1a8cd2142ec041b78b0c64a53866c32b8e70b60268
    date: "2026-12-28"
---

# Migration Plan: Overview (Kinuya Candy Shop Sales Management System)

## 1. Background / purpose of the migration

Kinuya Candy Shop relies on notebooks and the memory of the shop representative for the records of sales, inventory, and credit, which causes missed entries and extra work to check outstanding credit balances.

The records in the notebooks are migrated to the sales management system on the shop tablet. The purpose of the migration is to reach a state in which the shop representative and the family user representative can record sales, inventory, and credit with the same procedure. This plan defines the policy and decision points of the migration.

The result of the migration is that the outstanding credit balances and current inventory are migrated to the system without anything being missed, and that after 1 week of parallel recording, shop operations can continue with the records in the system as the authoritative source.

## 2. Premises and constraints

- The shop operates as a single shop with one tablet. The migration work is also done on this device.
- _ASSUMPTION_: Because few visitors come on weekday mornings, the shop closes temporarily in the morning of the switchover day for the import and the operation check. It opens at noon, and production use starts. Business may be stopped only in the morning of the switchover day, and the closing time is not changed. The closure is announced with a notice in the shop from the week before.
- Printouts of the copying sheets, which contain the names, contact details, and outstanding credit balances of customers, are kept in the locked drawer of the in-shop ledger storage shelf and are not taken out of the shop. They are shredded and discarded after the switch of the authoritative source.
- The tablet has a screen lock, and only the shop representative and the family user representative know the passcode to unlock it.
- The migration sources are the paper product notebook and regular customer notebook (customer field and credit field). There is no electronic migration source.
- What is out of scope is shown in “List of migration targets (scope / out of scope)”.
- _UNDECIDED_: The switchover day. The shop representative decides it after seeing the results of the migration rehearsal.

## 3. Migration method and period (method / phases / timeline)

The migration is a parallel migration. For 1 week from the switchover day, sales are recorded in both the notebooks and the system, and the two are compared in the daily closing with the notebooks as the authoritative source. When the discrepancies in the parallel recording have settled, the records in the system become the authoritative source.

The period, purpose, and completion condition of each phase are as follows.

| Phase                                           | Period                                                            | Purpose                                                                                                             | Deliverable/completion condition                                                                                                                                                                                                                                                            |
| ----------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preparation                                     | From 4 weeks before the switchover day                            | Copy the products, customers, and outstanding credit balances into the copying sheets, and try the import           | Before the first rehearsal, 21 days before the switchover day, the comparison of all records in the copying sheets with the original notebooks (including the read-through check of the outstanding credit balances) is done, and the import and comparison pass in the migration rehearsal |
| Final stocktaking and determination of balances | The day before the switchover day (after the close of business)   | Recount the current inventory, and update the outstanding credit balances to the values of the last rows of the day | The results of the final stocktaking and the final balance of each customer are written in the copying sheets, and the read-through check of the balances against the original notebooks and the check by the shop representative are done                                                  |
| Migration and verification                      | The morning of the switchover day (temporary closure)             | Import the copying sheets, and compare the counts and balances with the original notebooks                          | The counts of products and customers, and the outstanding credit balances in total and per customer, match the original notebooks                                                                                                                                                           |
| Parallel recording                              | 1 week from noon on the switchover day                            | Record sales in both the notebooks and the system, and compare them in the daily closing                            | In the daily closing of each business day, the discrepancies in the sales amount and the total outstanding credit balance are 0 yen, or the reason for the discrepancy is recorded                                                                                                          |
| Switch of the authoritative source              | After the close of business on the last day of parallel recording | Make the records in the system the authoritative source, and stop recording in the notebooks                        | The shop representative approved the switch of the authoritative source, and told the family user representative that sales and credit are recorded only in the system from then on                                                                                                         |

## 4. List of migration targets (scope / out of scope)

The business operations, functions, interfaces, and data that are migrated, and what is not migrated, are as follows.

| Category           | Target                                                                                  | Notes                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Business operation | Over-the-counter sales, credit sales, credit settlement, inventory check, daily closing | Performed with both the notebooks and the system during the period of parallel recording                                                                                             |
| Function           | Sales screen, inventory screen, credit screen, daily closing screen                     | In the operation check in the morning of the switchover day, the recording and cancellation of cash sales and credit sales, and the permission to change selling prices, are checked |
| Interface          | None                                                                                    | Integration with suppliers is out of scope, and the migration destination has no exchanges with the outside                                                                          |
| Data               | Product ledger                                                                          | Copied from the product notebook into the copying sheet and imported                                                                                                                 |
| Data               | Current inventory                                                                       | The results of the final stocktaking counted on the day before the switchover day are migrated. The history of receipts and issues is not migrated                                   |
| Data               | Customer ledger and outstanding credit balances                                         | Copied from the regular customer notebook. For outstanding credit balances, only the balance of each customer is migrated, and the line items of credit sales are not migrated       |
| Out of scope       | Past sales notebooks, purchase notebooks, line items of credit sales                    | Kept on paper, and referred to when there is an inquiry. The detailed migration procedure and comparison method are defined in `dmd-index`                                           |
| Out of scope       | Integration with suppliers, accounting of sales                                         | Out of scope for the initial release, and not migrated                                                                                                                               |

## 5. Success conditions and acceptance criteria

### 5.1. Acceptance criteria by item

The criteria and measurement methods used for the acceptance decision, and the handling when a criterion is not met, are as follows.

| Item                                     | Criterion                                                                                | What is measured (target data/period/business operation)                                                                      | Measurement/evidence                                                                              | Assessed by         | Handling on failure (rollback/postponement/alternative procedure)                                                                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business downtime                        | Only the temporary closure in the morning of the switchover day                          | Opening at noon on the switchover day (acceptance of over-the-counter sales and credit sales)                                 | Migration work log (record of whether sales were accepted at noon)                                | Shop representative | If the work does not finish by the opening at noon, postpone, and do business with only the notebooks                                                      |
| Match of the outstanding credit balances | The discrepancies in the balance of each customer and in the total are 0 yen             | All customers in the regular customer notebook (balances at the time of the migration)                                        | Comparison sheet of the balance list output after the import and the original notebook            | Shop representative | Correct the balances of the customers with discrepancies and import again. If they cannot be corrected in the morning, postpone                            |
| Match of the counts                      | The discrepancies in the counts of products and customers are 0                          | Product ledger and customer ledger (all records at the time of the migration)                                                 | Comparison sheet of the counts in the import results and the number of rows in the copying sheets | Developer           | Add what is missing to the copying sheets and import again                                                                                                 |
| Match of the inventory quantities        | All products match the quantities of the final stocktaking                               | Current inventory (quantities counted on the day before the switchover day)                                                   | Comparison sheet of the inventory list after the import and the final stocktaking sheet           | Shop representative | Correct the inventory quantities of the products that do not match and import again                                                                        |
| Match of the parallel recording          | The discrepancies in the sales amount and the total outstanding credit balance are 0 yen | Daily closing of each business day in the 1 week of parallel recording (over-the-counter sales, credit sales, and settlement) | Discrepancy field of the daily closing record, and notes on the reasons for discrepancies         | Shop representative | If there is a day on which a discrepancy without a known reason remains, extend the parallel recording and postpone the switch of the authoritative source |

### 5.2. Minimum conditions for GO/NO-GO

Whether to go ahead with production use and the switch of the authoritative source (GO/NO-GO) is decided with the following minimum conditions.

- Before the opening at noon, all comparisons of the outstanding credit balances, counts, and inventory quantities match, and the sample comparison has passed.
- The shop representative and the family user representative were each able to record and cancel one cash sale and one credit sale with their own account on the device after the migration. The change of a selling price with the account of the family user representative was refused.
- The condition for the switch of the authoritative source is that no discrepancy without a known reason remains as of the daily closing on the last day of parallel recording.

## 6. Team structure and roles (including the GO decision)

The division of the decisions on production use and the switch of the authoritative source, and of the migration work and support, is as follows.

| Role                                               | Owner                      | Responsibility                                                                                                                                                                                                | Contact/decision                                                                                                                                        |
| -------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GO decision and switch of the authoritative source | Shop representative        | Decides on production use and the switch of the authoritative source with the minimum conditions for GO/NO-GO in “Success conditions and acceptance criteria”. Checks the quantities of the final stocktaking | The shop representative also decides on a postponement and on an extension of parallel recording                                                        |
| Performing the migration                           | Developer                  | Imports the copying sheets, and creates the comparison sheets of the counts, balances, and inventory quantities                                                                                               | If the comparison shows a discrepancy, tells the shop representative and consults on how to correct it                                                  |
| Check of the comparison                            | Peer reviewer              | Reads the comparison sheets through against the original notebooks as a third party                                                                                                                           | Writes the results of the read-through check in the comparison sheets                                                                                   |
| Shopkeeping during parallel recording              | Family user representative | Records sales in both the notebooks and the system during the period of parallel recording                                                                                                                    | On noticing a mismatch in the records, leaves a note on the spot and passes it to the shop representative at the daily closing                          |
| Technical support                                  | Technical mentor           | Isolates the causes of import failures and problems with the device, and advises on how to fix them                                                                                                           | For a problem that cannot be fixed in the morning, proposes a postponement to the shop representative                                                   |
| Post-migration operational support                 | Shop operations advisor    | During the hypercare period, asks about difficulties in the handoff between shopkeepers, and advises on how to improve operations                                                                             | At the weekend, tells the shop representative the difficulties heard about; the shop representative decides whether to change the shopkeeping procedure |

## 7. Migration risks and countermeasures

For each migration risk, the impact, the countermeasure, and the way of detection and decision are as follows.

| Risk                                                                        | Impact                                                                                       | Countermeasure                                                                                                                                         | Detection/decision                                                                                                                                                        |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Omissions and errors in copying the outstanding credit balances             | Incorrect amounts charged to regular customers, and loss of trust                            | The peer reviewer reads all records of the copying sheets through against the original notebooks                                                       | Customers with a discrepancy in the comparison sheet of the balances. The shop representative decides how to correct it and whether a postponement is needed              |
| Sales between the final stocktaking and the switchover that are not counted | The inventory quantities after the migration are off, and replenishment decisions are wrong  | The final stocktaking is done after the close of business on the previous day, and the shop is closed temporarily in the morning of the switchover day | Comparison sheet of the inventory quantities. If there is a product whose inventory discrepancy continues in the daily closing during parallel recording, it is recounted |
| Burden of recording twice, in the notebooks and the system                  | Entries are missed during shopkeeping, and the reasons for discrepancies are not left either | Parallel recording is limited to 1 week, and for a missed entry a note is left on the spot                                                             | If a discrepancy without a known reason appears in the daily closing, the shop representative decides whether to extend parallel recording                                |
| The work does not finish in the morning of the switchover day               | At the opening at noon, it is not settled where to record                                    | The working time is measured in the migration rehearsal, and it is confirmed that the work fits in the morning                                         | If the comparison is not finished before opening, the shop representative decides on a postponement                                                                       |

## 8. Cutover overview (timeline of the day / decision points / rollback policy)

### 8.1. Timeline and decision points

The details of the work procedure of the day are placed in `cop-index`.

The following table shows how the event at each time corresponds to the completion condition, decision point, and handling on failure.

| Time (relative)                       | Event                                          | Completion condition                                                                                                                                                                                                                                         | Decision point | Handling on failure                                                                                                                       |
| ------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Day T-1 (after the close of business) | Final stocktaking                              | The shop representative checked the results of counting the current inventory of all products                                                                                                                                                                | GO1            | Postponement (switchover canceled): If the counting does not finish, put off the switchover day, and continue business with the notebooks |
| Day T (morning, during the closure)   | Import and comparison of the copying sheets    | All comparisons of the counts, outstanding credit balances, and inventory quantities matched, and the sample comparison passed                                                                                                                               | GO2            | Alternative procedure: Correct the discrepancies and import again (once at most in the morning). If they cannot be corrected, postpone    |
| Day T (morning, during the closure)   | Operation check                                | With each of the accounts of the shop representative and the family user representative, one cash sale and one credit sale were recorded and could be canceled. The change of a selling price with the account of the family user representative was refused | GO3            | Rollback: Do not use the imported data, and do business with only the notebooks                                                           |
| Day T (noon, opening)                 | Start of production use and parallel recording | The first sale was recorded in both the notebook and the system                                                                                                                                                                                              | -              | Alternative procedure: Record sales that cannot be recorded in the system only in the notebook, and add them at the daily closing         |
| Day T+7 (after the close of business) | Switch of the authoritative source             | In the daily closing on the last day of parallel recording, no discrepancy without a known reason remains in the sales amount or the total outstanding credit balance                                                                                        | GO4            | Postponement: Extend parallel recording, and continue with the notebooks as the authoritative source                                      |

### 8.2. Rollback policy

- The handling on failure at each decision point is as shown in the table above, and after a postponement the shop representative sets a new switchover day.
- During the period of parallel recording, the notebooks are the authoritative source, so no records are lost even if the system is stopped.

## 9. Post-migration hypercare policy

For the intensive support after the switch of the authoritative source (hypercare), the period, team structure, contact point, and guideline for the service level agreement (SLA) are as follows.

| Item                        | Policy                                                                                                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Monitoring period           | 2 weeks from the switch of the authoritative source                                                                                                                                                                                                                                        |
| Team structure              | The developer attends the daily closing after the close of business, and the shop operations advisor asks about difficulties in the handoff between shopkeepers                                                                                                                            |
| Range of the response       | Correction of errors in the records, explanation of unclear points of operation, and first isolation of the cause of problems with the device                                                                                                                                              |
| Contact point/SLA guideline | The shop representative receives difficulties that arise during shopkeeping, and the developer responds no later than the daily closing after the close of business on the same day                                                                                                        |
| Old system                  | The product notebook and the regular customer notebook, which are the migration source, are kept on the in-shop ledger storage shelf after the switch of the authoritative source as well, for inquiries about outstanding credit balances. The retention period is defined in `dmd-index` |

Related documents:

- `dmd-index`: Data migration design (copying sheets, import, and method of the comparison)
- `mtp-index`: Migration test plan (migration rehearsal plan: measurement of the working time and pass/fail criteria of the comparison)
- `cop-index`: Cutover plan (work procedure and decision points of the switchover day)
- `otp-index`: Operations transition plan (operation of parallel recording and the contact for inquiries after the switch of the authoritative source)
