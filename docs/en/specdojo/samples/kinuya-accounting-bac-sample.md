---
specdojo:
  id: specdojo:kinuya-accounting-bac-sample
  type: requirement
  status: draft
  rulebook: specdojo:bac-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-fact-ledger-sample
    - specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample
    - specdojo:kinuya-accounting-cdfd-bridge-sample
    - specdojo:kinuya-accounting-bps-monthly-journal-file-sample
    - specdojo:kinuya-accounting-bps-import-reconciliation-sample
    - specdojo:kinuya-accounting-mip-index-sample
    - specdojo:kinuya-accounting-br-journal-mapping-sample
    - specdojo:kinuya-accounting-br-monthly-import-content-sample
    - specdojo:kinuya-accounting-dmd-opening-balance-sample
    - specdojo:kinuya-accounting-bps-advisor-report-sample
    - specdojo:kinuya-accounting-br-receivable-check-sample
  translated_from:
    locale: ja
    source_hash: 7dd074c56d2da55796807be3776a64444e0222bfaca541eb838a16baf014a7d8
    date: "2026-12-29"
---

# Business Acceptance Criteria for the Kinuya Accounting Bridge

Define the conditions under which the business accepts that the shop representative completes the books for sales and purchases with one import a month, fixes duplicate registrations and corrections with reversals, delivers a monthly confirmation report to the successor tax accountant, starts the books on January 1, 2027 without interruption, and can continue across the boundary of a fiscal year.

## 1. Overview

- Acceptance target: Creation of the monthly journal file, reconciliation of the import, the monthly confirmation report for the tax accountant, and the one-time migration of the books (opening balances).
- Intended audience and business issue: The shop representative and the successor tax accountant. The shop representative stops copying to handwritten notebooks, and moves to bookkeeping in the cloud accounting service, which the successor tax accountant requires. The successor tax accountant confirms the results every month.
- Business value and corresponding scenario IDs: Confirm BV-01 (one import a month without retyping) with BAC-01 to BAC-05 and BAC-09, BV-02 (starting the books without interruption) with BAC-06, BV-03 (books that can be traced to the closing) with BAC-01, BAC-03, and BAC-07, and BV-04 (monthly confirmation) with BAC-08.
- Usage situation and scope (start point and end point): From the finalization of the closing on the last business day of the month to the reconciled records and the notification of the confirmation report, and from the finalization of the closing of December 31, 2026 to the finalization of the opening balances. The behavior at the boundary of a fiscal year (BAC-07 and BAC-09) is accepted as a function, and operation from July 2027 onward is not included in the scope.
- Out of scope and delegated to: The general journal, trial balance, financial statements, and tax return (the cloud accounting service and the tax accountant); entries for payments to wholesalers, expenses, cash deposits, and withdrawals for the household (entered directly by the shop representative); reconciliation of the balance of accounts payable; and the management of the closing, sales on credit, and purchases in sales management (these are the business of sales management; of these, the acceptance of cash sales is defined in [[specdojo:bac-sample|Business Acceptance Criteria for Cash Sales]]; the acceptance criteria for sales on credit and purchases have not been created, so this document takes as a premise that the closing results are correct).
- Basis: AC-01 to AC-07 of [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]], each BPS and BR, the migration plan, and the data migration design.

| Role                     | What to confirm and agree on                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative      | Compares the results of all scenarios with the records, and decides whether to accept them                                                                                         |
| Successor tax accountant | Checks how to trace from the description to the closing in BAC-01, merchandise, owner's capital, and the balancing in BAC-06, and the content of the confirmation report in BAC-08 |

## 2. Acceptance criteria

Common premises: Each scenario takes the following as its premises, and only the differences and specific values are written.

- The person in charge and the authority are the shop representative in all cases. The amounts are `_ASSUMPTION_` examples. The evidence is placed in the private shared folder of the shop, and customer names are not copied.
- _ASSUMPTION_: Books for acceptance checks (a business entity separate from that of the production books) can be created in the cloud accounting service (missing fact M-14 of the [[specdojo:kinuya-accounting-prj-fact-ledger-sample|Fact Ledger]]). Except for BAC-06, check with those books and a copy of sales management for acceptance checks, setting up the start state for each scenario. Do not leave entries in the production books.
- The current fiscal year is 2027, and January has 24 business days (Sundays and January 1 to 3 are non-business days). Every account in the account mapping table has a tax category and a confirmation date by the successor tax accountant.
- Assess the reconciliation by whether the entry count, debit total, and credit total match. If they do not match, the reconciliation event does not occur.

### 2.1. BAC-01 Import and reconcile the January file

Basis (documents and item IDs of the business specifications): S-01 to S-04 of [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]], S-01 to S-03 of [[specdojo:kinuya-accounting-bps-import-reconciliation-sample|Import Reconciliation]], M-01 to M-06 of [[specdojo:kinuya-accounting-br-journal-mapping-sample|Conversion from Closing Results to Journal Entries]], and AC-01 and AC-05.

#### 2.1.1. Premises

- Start state: All 24 business days of January have version 1 of the closing, and the import log has no reconciled closings.
- Inputs: The totals of the January closings are cash sales of 480,000 yen (24 days), credit sales of 12,000 yen (10 days), credit payments received of 9,600 yen (6 days), purchases of 330,000 yen (8 days; including both those paid in cash and those paid at the end of the month), a cash shortage of 50 yen (1 day), and a cash overage of 30 yen (1 day).

#### 2.1.2. Operation

- Person in charge and business activity: The shop representative creates and finalizes the January file, imports it, and reconciles it.

#### 2.1.3. Expected results

- Changes in states and records: The file is finalized with 50 entries and with both the debit total and the credit total at 831,680 yen. 50 entries are registered in the cloud accounting service, and 24 closings are recorded in the import log as reconciled. The total of Sales is 492,000 yen and the total of Purchases is 330,000 yen, matching the totals of the January sales and purchase amount in sales management, respectively. The credit side of purchases is always Accounts payable, and no payment entries are created.
- Handoff destination, content, and condition to resume: Pass the reconciled closings to the creation of the February file.

#### 2.1.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-01 passes.

| Corresponding expected result / case ID     | Verifier                 | When to check                            | Where to observe (evidence)                                   | What to compare against                                                                                                                                 |
| ------------------------------------------- | ------------------------ | ---------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry count, totals, and reconciled         | Shop representative      | Immediately after the reconciliation     | Import log, acceptance check record                           | 50 entries, 831,680 yen, 24 closings                                                                                                                    |
| Totals of Sales and Purchases               | Shop representative      | Immediately after the reconciliation     | Totals of Sales and Purchases in the cloud accounting service | January sales of 492,000 yen and purchase amount of 330,000 yen in sales management                                                                     |
| Credit side of purchases                    | Shop representative      | Immediately after the reconciliation     | Monthly journal file                                          | 8 entries of Purchases/Accounts payable, and 0 entries of Accounts payable/Cash and Accounts payable/Ordinary deposits                                  |
| Tracing from the description to the closing | Successor tax accountant | After the reconciliation, by February 10 | Acceptance check record                                       | The closing date, category, and amount in the descriptions of any 5 entries including at least one purchase entry, and the closings in sales management |

### 2.2. BAC-02 Recreating a reconciled month does not register it in duplicate

Basis (documents and item IDs of the business specifications): I-04 and I-07 (K-02) of [[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]], and AC-02.

#### 2.2.1. Premises

- Start state: BAC-01 has been completed, and the 24 closings of January have been reconciled.
- Inputs: Target month 2027/01.

#### 2.2.2. Operation

- Person in charge and business activity: The shop representative creates the January file once more.

#### 2.2.3. Expected results

- Changes in states and records: The decision results in nothing to import, and the registered entry count in the cloud accounting service stays at 50. The flow ends normally without proceeding to the import and reconciliation and without creating a confirmation report.
- What is not finalized at a stop: A new file, and the event of its finalization.

#### 2.2.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-02 passes.

| Corresponding expected result / case ID | Verifier            | When to check                   | Where to observe (evidence)                                         | What to compare against |
| --------------------------------------- | ------------------- | ------------------------------- | ------------------------------------------------------------------- | ----------------------- |
| Nothing to import, and entry count      | Shop representative | Immediately after the operation | Result of the decision, entry count in the cloud accounting service | No file, 50 entries     |

### 2.3. BAC-03 Fix with reversals a closing corrected after the import

Basis (documents and item IDs of the business specifications): I-05 (K-03) of the decision, S-03 of [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]], and AC-03.

#### 2.3.1. Premises

- Start state: BAC-01 has been completed, and version 1 of 1/20 (cash sales 21,000 yen, credit sales 600 yen, purchases 45,000 yen) has been reconciled. In sales management, 1/20 was corrected to version 2 (cash sales 20,500 yen, credit sales 600 yen, purchases 42,000 yen). All 24 business days of February have version 1 of the closing.
- Inputs: Target month 2027/02.

#### 2.3.2. Operation

- Person in charge and business activity: The shop representative creates and finalizes the February file, imports it, and reconciles it.

#### 2.3.3. Expected results

- Changes in states and records: The file contains the new entries of February, and 3 reversals and 3 version 2 entries with the transaction date 2027/01/20. When the reconciliation matches, version 2 of 1/20 and the February closings become reconciled. The net amounts of 1/20 in the cloud accounting service become 21,100 yen for Sales and 42,000 yen for Purchases (both are the totals of version 2).

#### 2.3.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-03 passes.

| Corresponding expected result / case ID | Verifier            | When to check                        | Where to observe (evidence)                                             | What to compare against                                                                                                                          |
| --------------------------------------- | ------------------- | ------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reversals and version 2 entries         | Shop representative | Immediately after the finalization   | Monthly journal files for January and February                          | 3 reversals (the same as the version 1 entries of 1/20 in the January file except that debit and credit are swapped), and 3 entries of version 2 |
| New entries of February                 | Shop representative | Immediately after the finalization   | Monthly journal file                                                    | The 24 closings of February. The totals of Sales and Purchases match the February sales and purchase amount in sales management                  |
| February closings                       | Shop representative | Immediately after the reconciliation | Import log                                                              | The 24 closings of February are reconciled                                                                                                       |
| Net amounts of 1/20                     | Shop representative | Immediately after the reconciliation | Sales and Purchases of 1/20 in the cloud accounting service, import log | 21,100 yen, 42,000 yen, and version 2 of 1/20 is reconciled                                                                                      |

### 2.4. BAC-04 Reverse in the next month what was imported twice

Basis (documents and item IDs of the business specifications): S-04 and E-03 of [[specdojo:kinuya-accounting-bps-import-reconciliation-sample|Import Reconciliation]], and I-06 (K-06) of the decision.

#### 2.4.1. Premises

- Start state: The file of BAC-01 was finalized, and was imported twice by mistake before the reconciliation.
- Inputs: The January file (50 entries), and version 1 of the closing on the 24 business days of February.

#### 2.4.2. Operation

- Person in charge and business activity: The shop representative reconciles the import, and checks and records the mismatch for each closing. The shop representative then creates the February file, imports it, and reconciles it.

#### 2.4.3. Expected results

- Changes in states and records: In the reconciliation of January, the registered entry count is 100, which is a mismatch. Because all 24 closings are registered twice, they are recorded in the import log as both reconciled and duplicate registration. For January, the February file contains only the reversals of the 50 entries (0 corrected entries for January), and when the reconciliation of February matches, the January totals in the cloud accounting service return to 492,000 yen for Sales and 330,000 yen for Purchases.
- Handoff destination, content, and condition to resume: Pass the duplicate registrations to the creation of the February file.

#### 2.4.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-04 passes.

| Corresponding expected result / case ID   | Verifier            | When to check                                    | Where to observe (evidence)                                           | What to compare against                                               |
| ----------------------------------------- | ------------------- | ------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Mismatch and duplicate registrations      | Shop representative | Immediately after the reconciliation of January  | Import log                                                            | 100 entries, and 24 closings as reconciled and duplicate registration |
| Return of the January Sales and Purchases | Shop representative | Immediately after the reconciliation of February | January totals of Sales and Purchases in the cloud accounting service | 492,000 yen, 330,000 yen                                              |

### 2.5. BAC-05 Cancel the import because of an unregistered account

Basis (documents and item IDs of the business specifications): S-01 and E-02 of [[specdojo:kinuya-accounting-bps-import-reconciliation-sample|Import Reconciliation]], and P-05-01 and E-02-01 of [[specdojo:kinuya-accounting-cdfd-bridge-sample|Bridge CDFD]].

#### 2.5.1. Premises

- Start state: The file of BAC-01 has been finalized and has not been imported yet.
- Inputs: The file of BAC-01 (including the entry for the cash overage of 30 yen).
- Differences from the common premises: The account “Miscellaneous income” was removed from the books for acceptance checks.

#### 2.5.2. Operation

- Person in charge and business activity: The shop representative imports the file, and cancels the import when asked to add or convert the account.

#### 2.5.3. Expected results

- Changes in states and records: No entries are registered in the cloud accounting service, and no accounts are added. The unregistered account “Miscellaneous income” is passed to the revision of the account mapping table.
- What is not finalized at a stop: Reconciled closings.
- Handoff destination, content, and condition to resume: When the confirmation date by the successor tax accountant is entered and the shop representative has added “Miscellaneous income” to the cloud accounting service, start over from the import with the same file. After starting over, 50 entries are registered exactly once.

#### 2.5.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-05 passes.

| Corresponding expected result / case ID | Verifier            | When to check                                                            | Where to observe (evidence)                                                       | What to compare against                                                        |
| --------------------------------------- | ------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| No registration, and handoff            | Shop representative | Immediately after canceling                                              | Entry count and accounts in the cloud accounting service, acceptance check record | 0 entries, no accounts added, and the account passed is “Miscellaneous income” |
| Resumption after the revision           | Shop representative | Immediately after the reconciliation of the import that was started over | Confirmation date in the account mapping table, import log                        | A confirmation date is present, 50 entries                                     |

### 2.6. BAC-06 Move the opening balances and make them balance

Basis (documents and item IDs of the business specifications): MC-01 to MC-03 (GO1 to GO3) of [[specdojo:kinuya-accounting-mip-index-sample|Migration Plan]], steps 2 to 4, C-04, and the verification method of [[specdojo:kinuya-accounting-dmd-opening-balance-sample|Data Migration Design]], and AC-04 and AC-07. Assess the year-end balances (AC-04) by the initial acceptance, and merchandise and owner's capital (AC-07) after the 2026 year-end accounts are finalized.

#### 2.6.1. Premises

- Start state: The closing of December 31, 2026 is finalized, and MC-01 has passed (every account has a tax category and a confirmation date by the successor tax accountant).
- Inputs: Cash 85,000 yen, ordinary deposits 420,000 yen, accounts receivable (sales on credit) 23,400 yen, and accounts payable 61,000 yen. Merchandise in the 2026 year-end accounts 150,000 yen.
- Differences from the common premises: This is done in the production books (because the opening balances can be entered again).

#### 2.6.2. Operation

- Person in charge and business activity: The shop representative enters the year-end balances and the provisional owner's capital and compares them, and after the year-end accounts are finalized, enters merchandise and owner's capital and confirms that they balance.

#### 2.6.3. Expected results

- Changes in states and records: The 4 accounts are entered with a difference of 0 yen, and the provisional owner's capital becomes 467,400 yen (at this point AC-04 passes, and operation may start with the provisional value). After merchandise is entered, owner's capital is finalized at 617,400 yen, and the total assets of 678,400 yen equal the total of liabilities and owner's capital.
- What is not finalized at a stop: If they do not balance, owner's capital is not finalized.
- Handoff destination, content, and condition to resume: Pass the finalized opening balances to the successor tax accountant.

#### 2.6.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-06 passes.

| Corresponding expected result / case ID     | Verifier                                      | When to check                                                                             | Where to observe (evidence)                                        | What to compare against               |
| ------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------- |
| 4 accounts and provisional owner's capital  | Shop representative                           | Immediately after entering the year-end balances (before the initial acceptance)          | Migration record                                                   | Migration source values, 467,400 yen  |
| Merchandise, owner's capital, and balancing | Shop representative, successor tax accountant | Immediately after entering merchandise and owner's capital (March 29, 2027 at the latest) | Migration record, opening balances in the cloud accounting service | 150,000 yen, 617,400 yen, 678,400 yen |

### 2.7. BAC-07 Report a correction to a closing of the previous fiscal year without importing it

Basis (documents and item IDs of the business specifications): I-01 (K-05) of the decision, and E-03 of [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]].

#### 2.7.1. Premises

- Start state: Version 1 of 2027/12/28 has been reconciled, and sales management has version 2. All business days of January 2028 have version 1 of the closing.
- Inputs: Target month 2028/01.
- Differences from the common premises: The current fiscal year is 2028.

#### 2.7.2. Operation

- Person in charge and business activity: The shop representative creates the January 2028 file, and informs the successor tax accountant of the out-of-year correction.

#### 2.7.3. Expected results

- Changes in states and records: The file contains only the new entries of January 2028, and contains neither the reversals nor the version 2 entries of 2027/12/28. 2027/12/28 is shown as an out-of-year correction.
- What is not finalized at a stop: Version 2 of 2027/12/28 does not become reconciled.
- Handoff destination, content, and condition to resume: The shop representative informs the successor tax accountant of the correction of 2027/12/28.

#### 2.7.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-07 passes.

| Corresponding expected result / case ID | Verifier            | When to check                      | Where to observe (evidence)                  | What to compare against                                                 |
| --------------------------------------- | ------------------- | ---------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------- |
| Out-of-year correction                  | Shop representative | Immediately after the finalization | Monthly journal file, result of the decision | 0 entries for 2027/12/28, and the display of the out-of-year correction |
| Handoff to the successor tax accountant | Shop representative | Immediately after informing        | Import log, acceptance check record          | The closing date reported, 2027/12/28, and the date of informing        |

### 2.8. BAC-08 Deliver the monthly confirmation report to the tax accountant

Basis (documents and item IDs of the business specifications): S-01 to S-03 and E-01 of [[specdojo:kinuya-accounting-bps-advisor-report-sample|Monthly Confirmation Report for the Tax Accountant]], R-01 to R-03 (N-01 and N-02) and Z-03 of [[specdojo:kinuya-accounting-br-receivable-check-sample|Reconciliation of Outstanding Credit Balances]], and AC-06.

#### 2.8.1. Premises

- Start state: BAC-01 has been completed, and January has been reconciled. The opening balance of accounts receivable (sales on credit), 23,400 yen, has been entered.
- Inputs: The total outstanding credit balance at the end of January in sales management, 25,800 yen.
- Differences from the common premises: A folder shared with the successor tax accountant can be used.

#### 2.8.2. Operation

- Person in charge and business activity: The shop representative compares the outstanding credit balances, creates the January confirmation report, places it in the shared folder, and notifies the successor tax accountant.

#### 2.8.3. Expected results

- Changes in states and records: In BAC-08-A and BAC-08-B, the confirmation report shows an entry count of 50, a total of 831,680 yen, 0 corrections, and the reconciliation result of the outstanding credit balances, and the notification date is recorded. No customer names appear.
- What is not finalized at a stop: In BAC-08-C, no decision is made, so no confirmation report is created and no notification date is recorded. BAC-08-B, in which the balances merely do not match, is delivered without stopping.
- Handoff destination, content, and condition to resume: The successor tax accountant checks the confirmation report. For BAC-08-C, when the shop representative has entered the opening balance of 23,400 yen, start over from the reconciliation of the outstanding credit balances.

| Case ID  | Conditions and inputs                                                                                                                             | Expected result (observation point)                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| BAC-08-A | The balance of accounts receivable (sales on credit) at the end of January is 25,800 yen                                                          | The reconciliation of the outstanding credit balances in the confirmation report is a match (difference of 0 yen)                                                              |
| BAC-08-B | The opening balance was entered again as 22,800 yen, making the balance of accounts receivable (sales on credit) at the end of January 25,200 yen | The reconciliation of the outstanding credit balances in the confirmation report is a mismatch (difference of +600 yen), with a statement that the cause is being investigated |
| BAC-08-C | The opening balance of accounts receivable (sales on credit) has not been entered                                                                 | The reconciliation of the outstanding credit balances results in “No decision (Z-03)”, and there is neither a confirmation report nor a notification date                      |

#### 2.8.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-08 passes.

| Corresponding expected result / case ID | Verifier                 | When to check                                 | Where to observe (evidence)                           | What to compare against                                                                                     |
| --------------------------------------- | ------------------------ | --------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| BAC-08-A, BAC-08-B                      | Shop representative      | Immediately after the notification            | Monthly confirmation report                           | Entry count, totals, and reconciliation result, and the notification date is February 10 or earlier         |
| Stop of BAC-08-C                        | Shop representative      | Immediately after the stop                    | Work record of the shop representative, shared folder | The target month 2027/01 and the reason Z-03 are recorded, and there are 0 confirmation reports for January |
| Resumption of BAC-08-C                  | Shop representative      | Immediately after starting over and notifying | Monthly confirmation report                           | Difference of 0 yen and the notification date                                                               |
| No customer names                       | Successor tax accountant | After receipt, by February 10                 | Monthly confirmation report, acceptance check record  | 0 customer names and 0 balances of individual customers                                                     |

### 2.9. BAC-09 Fix a mismatch of December before switching the fiscal year

Basis (documents and item IDs of the business specifications): I-03, I-06, and I-07 (K-08) of the decision, T-02 of [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]], and S-04 and E-03 of [[specdojo:kinuya-accounting-bps-import-reconciliation-sample|Import Reconciliation]].

#### 2.9.1. Premises

- Start state: The reconciliation of December ended in a mismatch, and the import log shows version 1 of 12/10 (cash sales 20,000 yen, purchases 15,000 yen) as reconciled and duplicate registration, version 1 of 12/24 (cash sales 24,000 yen, credit sales 1,000 yen, purchases 30,000 yen) as unregistered, and the other December closings as reconciled. There are no outstanding fixes up to November.
- Inputs: Target month 2027/12.

#### 2.9.2. Operation

- Person in charge and business activity: The shop representative creates a fix file for the same December, imports it, and reconciles it. The shop representative decides once more for December, confirms that there is nothing to import, and then switches the fiscal year to 2028.

#### 2.9.3. Expected results

- Changes in states and records: The fix file has 5 entries in total, 2 reversals for 12/10 and 3 entries for 12/24, and both the debit total and the credit total are 90,000 yen. When the reconciliation matches, the December totals of Sales and Purchases match the December totals in sales management. The repeated decision results in nothing to import.
- What is not finalized at a stop: The fiscal year is not switched until the decision results in nothing to import. If the fix file does not match either, repeat the same fix.
- Handoff destination, content, and condition to resume: After the fiscal year is switched, the creation of the January 2028 file can start.

#### 2.9.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-09 passes.

| Corresponding expected result / case ID | Verifier            | When to check                            | Where to observe (evidence)                                                      | What to compare against                                             |
| --------------------------------------- | ------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Fix file                                | Shop representative | Immediately after the finalization       | Monthly journal file                                                             | 5 entries, 90,000 yen                                               |
| December Sales and Purchases            | Shop representative | After the reconciliation of the fix file | December totals of Sales and Purchases in the cloud accounting service           | December sales and purchase amount in sales management              |
| Switching the fiscal year               | Shop representative | Immediately after the switch             | Result of the decision, fiscal year in the cloud accounting service, work record | The switch to 2028 was made after the decision of nothing to import |

## 3. Notes / future issues

Do not pass a scenario on hold until its resolution condition is met, and do not substitute the passing of other scenarios for it. The shop representative records, where it is tracked, the date of the resolution and the record that was checked, and then starts the acceptance.

| Open question                                                                                                                                                                  | Affected scenario IDs and impact on acceptance                                                                                                                                                                         | Owner and decision maker | Decision timing and resolution condition                                                                                                                        | Where it is tracked                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| _UNDECIDED_: The tax category to assign to transactions of a tax-exempt business (missing fact M-06 of the [[specdojo:kinuya-accounting-prj-fact-ledger-sample\|Fact Ledger]]) | All of BAC-01 to BAC-09 are on hold, because the tax categories in the file are not decided and it cannot be imported, and BAC-06 cannot pass MC-01 either                                                             | Successor tax accountant | Account alignment in December 2026. The shop representative confirms that every account in the account mapping table has a tax category and a confirmation date | Register ticket (`PJR-KA03`)                    |
| _ASSUMPTION_: Separate books for acceptance checks can be created (missing fact M-14 of the Fact Ledger)                                                                       | All except BAC-06. If they cannot be created, check only BAC-01 with the production January file, and put the others on hold                                                                                           | Shop representative      | Account alignment in December 2026. The shop representative records in the acceptance check record that the books have been created                             | Candidate for the register (not registered yet) |
| _UNDECIDED_: The date on which the 2026 year-end accounts are finalized (missing fact M-07 of the Fact Ledger)                                                                 | Only merchandise, owner's capital, and the balancing (AC-07) of BAC-06 are on hold. The 4 accounts and the provisional owner's capital (AC-04) can be assessed first, and this does not prevent the initial acceptance | Current tax accountant   | The date is decided at the meeting in January 2027. Assess it when the shop representative has copied the finalized merchandise balance to the migration record | Register ticket (`PJR-KA04`)                    |
| _UNDECIDED_: The form in which the successor tax accountant is informed of out-of-year corrections (missing fact M-17 of the Fact Ledger)                                      | BAC-07 is not put on hold. Assess up to the display of the out-of-year correction and the record of informing, regardless of the form                                                                                  | Successor tax accountant | By December 2027. When the form is decided, reflect it in the handoff of BAC-07                                                                                 | Candidate for the register (not registered yet) |
