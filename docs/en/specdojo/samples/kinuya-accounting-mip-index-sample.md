---
specdojo:
  id: specdojo:kinuya-accounting-mip-index-sample
  type: project
  status: draft
  rulebook: specdojo:mip-index-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-scope-sample
    - specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample
  translated_from:
    locale: ja
    source_hash: 51ddd8d86749fcdb940f6324d888772e498a4a373abaea3a46457e329e520492
    date: "2026-12-23"
---

# Migration Plan: Overview (Kinuya Accounting Books)

## 1. Background / purpose of the migration

The current tax accountant retires in June 2027, and the successor tax accountant requires the use of a cloud accounting service. The accounts and the opening balances as of January 1, 2027 are migrated from the handwritten books to the cloud accounting service, so that the books for 2027 start on January 1 without a break. The migration is done only once, and the monthly import of journal entries is handled in the [[specdojo:kinuya-accounting-cdfd-overview-sample|bridge operations]].

## 2. Premises and constraints

- The migration destination is the production books in the cloud accounting service. Set the current fiscal year to 2027 before entering the opening balances.
- Do not move the start date of the books (January 1, 2027). The current tax accountant handles the books and tax return for 2026 with the handwritten books as they are.
- The allowable downtime is 0. Do not stop the business of the shop or the closing in sales management for the migration.
- The product inventory balance in the annual accounts for 2026 is not known until the current tax accountant finalizes the accounts. They must be finalized no later than the due date of the tax return for 2026 (March 15, 2027).
- The shop representative does the work alone, by manual entry. For the estimate of the amount of work, follow “Performance / time estimates” in the [[specdojo:kinuya-accounting-dmd-opening-balance-sample|Data Migration Design]].
- Do not copy customer names or the line items of sales on credit into the cloud accounting service or the migration record.
- _ASSUMPTION_: When an opening balance is entered again, it replaces the previous value. For how to check this, and for the handling when the value is not replaced, follow “Migration procedure (manual / batch / tool)” in the Data Migration Design.

## 3. Migration method and period (method / phases / timeline)

The migration is an all-at-once switchover in which the books are switched in a single step as of January 1, 2027. The opening balances are entered in two stages: the balances known at the end of the year, and the balances known after the annual accounts are finalized. There is no parallel period in which the books for 2027 are kept in both the handwritten books and the cloud accounting service, because it would double the work of the shop representative and split the authoritative source.

| Phase                                                    | Period                                                                                         | Purpose                                                                                | Deliverable/completion condition                                                                                                                                      |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Alignment of the accounts                             | December 2026                                                                                  | Align the accounts used for the import and the opening balances                        | Account mapping table. Every account has a tax category and the date of the check by the successor tax accountant                                                     |
| 2. Entry of the year-end balances                        | Early January 2027 (after the daily closing of December 31, 2026 is finalized)                 | Start the books from January with the balances known at the end of the year            | Migration record. Cash, ordinary deposits, accounts receivable, and accounts payable match the migration source, and the provisional owner's capital has been entered |
| 3. Finalization of product inventory and owner's capital | Within 2 weeks after the annual accounts for 2026 are finalized (no later than March 29, 2027) | Finalize the opening balances, and hand over the books to the successor tax accountant | Migration record. Product inventory and owner's capital have been entered, and total assets equal the total of liabilities and owner's capital                        |
| 4. Post-migration monitoring                             | Until the reconciliation for January to March 2027 is done (by April 10, 2027)                 | See whether errors in the opening balances remain in the monthly operations            | Import records and monthly check reports. Among the discrepancies in the outstanding credit balances for the 3 months, none caused by the opening balances remains    |

## 4. List of migration targets (scope / out of scope)

The Data Migration Design is the authoritative source for the extraction, mapping, conversion, and exclusion of each item.

| Category                    | Target                                                                          | Notes                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Business operation (target) | Bookkeeping from January 1, 2027                                                | The handwritten cash book, sales book, and expense book are not kept for 2027 onward                                                                                                                                     |
| Function (target)           | Setup of the accounts and opening balances in the cloud accounting service      | Only the addition of accounts and the entry of opening balances are done                                                                                                                                                 |
| Data (target)               | Accounts, and the opening balances as of January 1, 2027                        | The balances are cash, ordinary deposits, accounts receivable (sales on credit), accounts payable, product inventory, and owner's capital                                                                                |
| Interface (out of scope)    | Import of journal entries                                                       | The opening balances are entered by hand. The import is used starting with the closing results for January                                                                                                               |
| Data (boundary)             | Purchasing and unpaid amounts to wholesalers                                    | Unpaid amounts for goods received by December 31, 2026 go into accounts payable in the opening balances, and goods received on or after January 1, 2027 go into the monthly journal entries, so that they do not overlap |
| Out of scope                | Details of the transactions during 2026                                         | Only transactions of the current fiscal year can be imported, and the tax return for 2026 is prepared from the handwritten books                                                                                         |
| Out of scope                | Line items of sales on credit per customer, and accounts payable per wholesaler | The authoritative source for sales on credit is sales management, and the unpaid amount per wholesaler is known from the invoices. Totals are enough for the books                                                       |

## 5. Success conditions and acceptance criteria

AC-04 in the [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]] is assessed separately as MC-01 and MC-02, and AC-07 as MC-03. Initial acceptance requires only MC-01 and MC-02. For the method, follow “Verification method (count comparison / sample comparison / key values)” in the Data Migration Design.

| Item                                    | Criterion                                                                                                                                                              | What is measured (target data/period/business operation)                                                       | Measurement/evidence                                                 | Assessed by                                   | Handling on failure (rollback/postponement/alternative procedure)                                                                                                                               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MC-01 Alignment of the accounts         | 0 discrepancies between the mapping table and the accounts in the migration destination. 0 accounts without a check date or tax category                               | All 10 accounts in the account mapping table. Used for the import for January 2027 and the opening balances    | Comparison of the counts. Migration record                           | Shop representative, successor tax accountant | Postponement. Do not start entering the opening balances or creating the journal file for January; start them after all check dates are in place                                                |
| MC-02 Year-end balances                 | The discrepancy for each account is 0 yen. The provisional owner's capital has been entered                                                                            | Cash, ordinary deposits, accounts receivable (sales on credit), and accounts payable as of December 31, 2026   | Comparison with the values in the migration source. Migration record | Shop representative                           | Enter the accounts with a discrepancy again, and compare the 4 accounts again. Do not proceed to phase 3 until they pass                                                                        |
| MC-03 Balancing of the opening balances | The discrepancy in product inventory from the migration source is 0 yen. The difference between total assets and the total of liabilities and owner's capital is 0 yen | All 6 accounts in the opening balances as of January 1, 2027. After the annual accounts for 2026 are finalized | Comparison of the totals. Migration record                           | Shop representative, successor tax accountant | Do not finalize owner's capital. Compare the value of each account with the annual accounts from the current tax accountant, correct the account that causes the discrepancy, and compare again |

The minimum condition for GO is a pass of MC-01 for the decision to start entering the opening balances (GO1), a pass of MC-02 for the decision to start the books with the year-end balances (GO2), and a pass of MC-03 for the decision to finalize the opening balances (GO3). Once GO2 passes, the monthly operations, including the reconciliation of the outstanding credit balances and the check reports, may start even while product inventory and owner's capital are still provisional values.

## 6. Team structure and roles (including the GO decision)

| Role                     | Responsibility in the migration                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative      | Performs the migration and the comparisons, makes the GO/NO-GO decisions for GO1 to GO3, and receives inquiries after the migration                                                             |
| Successor tax accountant | Proposes and checks the accounts and tax categories (MC-01), and checks the finalized opening balances (MC-03). If they do not match, tells the shop representative, and the decision is not GO |
| Current tax accountant   | Finalizes the product inventory balance in the annual accounts for 2026, and checks the values in the annual accounts when MC-03 does not match                                                 |

When the shop representative cannot determine the cause of a discrepancy, the shop representative contacts, on the day it is found, the successor tax accountant if it concerns an account or tax category, or the current tax accountant if it concerns a value for 2026.

## 7. Migration risks and countermeasures

| Risk                                                                                                     | Impact                                                                    | Countermeasure                                                                                                                                                                | Detection/decision                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The tax category for transactions of a tax-exempt business is not decided during December 2026 (serious) | The entry of the opening balances and the import for January cannot start | Ask the successor tax accountant for a proposal at the beginning of December. If it is not in time for February 10, move to the alternative procedure in the cutover overview | On December 31, 2026, the shop representative counts the accounts without a check date, and decides GO1                                                                              |
| Finalization of the annual accounts for 2026 is delayed                                                  | Product inventory and owner's capital remain provisional                  | Start with the provisional owner's capital, and do not stop the monthly import                                                                                                | The shop representative sets the finalization date at the meeting in January 2027, and checks on the due date in “Premises and constraints” whether the accounts have been finalized |
| Unpaid amounts at the end of the year and purchases in January are counted twice or missed               | Accounts payable and purchases no longer match the actual amounts         | Separate them by the date the goods were received (the boundary in “List of migration targets (scope / out of scope)”)                                                        | In phase 2, the shop representative compares the receiving dates on the invoices with the purchase records in sales management                                                       |
| An error in a value for 2026 is found after the current tax accountant retires                           | There is no one to ask about the basis for a correction                   | Finish MC-03 within March, and keep a copy of the annual accounts at the shop                                                                                                 | At the end of phase 4, the shop representative checks whether anything remains to ask the current tax accountant                                                                     |

## 8. Cutover overview (timeline of the day / decision points / rollback policy)

T is the point at which the daily closing of December 31, 2026 is finalized.

| Time (relative)                                                 | Event                                                                         | Completion condition                                                                                                   | Decision point | Handling on failure                                                                                                                                                       |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Day T−30 to T                                                   | Alignment of the accounts                                                     | MC-01 passes                                                                                                           | GO1            | Postponement. Proceed after all check dates are in place. If this is not in time for the due date for January 2027 (February 10), move to the alternative procedure below |
| T                                                               | Finalization of the closing of the last business day of 2026                  | The cash on hand, outstanding credit balances, and purchase amount at the end of the year are kept in sales management | -              | Wait for the closing to be finalized. Do not enter guessed values                                                                                                         |
| By day T+10                                                     | Entry and comparison of the year-end balances and provisional owner's capital | MC-02 passes                                                                                                           | GO2            | Enter the accounts with a discrepancy again. Do not start the reconciliation of the outstanding credit balances or the monthly check reports until MC-02 passes           |
| After the annual accounts are finalized (finalized by day T+74) | Entry of product inventory and owner's capital, and check that they balance   | MC-03 passes                                                                                                           | GO3            | Leave owner's capital provisional, and correct the account that causes the discrepancy. Continue the monthly import                                                       |

The rollback policy is as follows.

- **When only the opening balances are rolled back**: This applies when GO2 or GO3 fails, or when an error is found after a pass. The shop representative invalidates the record of that round, enters the correct values again, and assesses them again with the same criteria. The monthly journal entries already imported are not touched.
- **Alternative procedure when the start of entry is delayed**: This applies when GO1 does not pass by February 10, 2027. Because the closing results are kept in sales management, the shop representative keeps notes of the date, payee, and amount only for payments to wholesalers and expenses, which have no record in sales management. When GO1 and GO2 pass, the shop representative enters the items in the notes, and catches up by importing in order from January. The start date of the books, January 1, 2027, does not change.

The procedure consists only of the 4 steps in the Data Migration Design and needs no minute-by-minute arrangement, so `cop-index` and `cop-<term>` are not created.

## 9. Post-migration hypercare policy

- **Period and team structure**: The shop representative monitors until the reconciliation for January to March 2027 is done (by April 10, 2027). The shop representative is the contact point, and the successor tax accountant tells the shop representative about any discrepancy noticed.
- **Range of the response and guideline**: A discrepancy caused by the opening balances is corrected by entering the opening balances again, within 1 week of finding it and before the journal file for the next month is created. A discrepancy caused by the monthly journal entries is corrected with the correction in the bridge.
- **Handover to the monthly operations**: If an account without a mapping is found after the migration, correct it in P-05 of the [[specdojo:kinuya-accounting-cdfd-bridge-sample|Bridge CDFD]]. Do not go back to the migration procedure.
- **Handling of the old books**: The handwritten books are closed with 2026, kept at the shop without further entries, and used only for reference. _ASSUMPTION_: The number of years to keep them is checked with the successor tax accountant before the current tax accountant retires.

When the scope, success conditions, decision points, way of rolling back, or post-migration monitoring (period, range of the response, contact point, and guideline) in this document changes, revisit the following documents.

- [[specdojo:kinuya-accounting-dmd-opening-balance-sample|Data Migration Design]]: Mapping, conversion, and verification of each item.
- [[specdojo:kinuya-accounting-bac-sample|Business Acceptance Criteria]]: Acceptance of the opening balances (BAC-06).
- `mtp-index` and `otp-index` are not created. The check of entry during the alignment of the accounts is enough as a rehearsal, and the start of the bridge operations is enough as the operations transition.
