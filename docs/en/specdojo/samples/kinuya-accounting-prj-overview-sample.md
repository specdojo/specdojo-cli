---
specdojo:
  id: specdojo:kinuya-accounting-prj-overview-sample
  type: project
  status: draft
  rulebook: specdojo:prj-overview-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-fact-ledger-sample
  translated_from:
    locale: ja
    source_hash: b6e94be4e7e214297df2b69af78768593b143ef2a1d647b0dd82b8ad09b83957
    date: "2026-12-29"
---

# Project Overview: Kinuya Accounting Bridge

The Kinuya accounting bridge passes the results of the daily closing in sales management to a cloud accounting service every month, in the import format for journal entries, and supports the migration from the handwritten books. In this way, it realizes a state in which the shop representative of Kinuya Candy Shop can keep the books in the cloud accounting service from January 1, 2027 onward.

## 1. Background

Kinuya Candy Shop is a sole proprietorship run by the shop representative alone, with family members helping to mind the shop. Annual sales are about 6 million yen, and the shop files a white tax return as a tax-exempt business. Payment in the shop is received in cash only, and sales on credit (deferred payment) are managed in sales management. Goods are purchased from wholesalers with cash payment and month-end payment.

At present, the shop representative hands the handwritten cash book, sales book, expense book, and receipts to the tax accountant at the end of each month, and the tax accountant does the bookkeeping and files the tax return. Sales management finalizes the sales, sales on credit, and purchase amount in the daily closing, but the shop representative copies the results into the handwritten books.

| Problem                                                                              | Frequency and impact                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sales and purchases closed in sales management are copied into the handwritten books | Every business day (about 25 days a month). _ASSUMPTION_: Copying and month-end preparation take about 6 hours a month (missing fact M-05 of the [[specdojo:kinuya-accounting-prj-fact-ledger-sample\|Fact Ledger]], `PJR-KA01`). This is replaced with the value that the shop representative measures in December 2026 |
| The current tax accountant retires in June 2027                                      | Once only. The tax accountant who takes over requires the use of a cloud accounting service, so with the handwritten books the bookkeeping and tax return cannot be entrusted to that tax accountant                                                                                                                     |
| The shop still files the white tax return                                            | Every year. _ASSUMPTION_: Without double-entry books, the conditions for the 650,000 yen deduction of the blue tax return cannot be met. The conditions are checked with the successor tax accountant                                                                                                                    |

## 2. Necessity

To keep entrusting the bookkeeping and tax return to the successor tax accountant, the books for 2027 must be kept in the cloud accounting service. If they are started partway through the year, the handwritten entries from January have to be entered again later, so the books are kept from January 1, 2027. The current tax accountant files the tax return for 2026 (by March 15, 2027) with the handwritten books as they are.

Sales management already holds the results of the daily closing. If the shop representative retypes them by hand, the work of copying is no different from when the books were handwritten, and copying errors also remain.

The successor tax accountant asks to check every month that the import results and the outstanding credit balances match, instead of checking everything together at the end of the year. If discrepancies are found every month, there is no need to trace their causes back at the end of the year.

_ASSUMPTION_: The issues to address are the shop representative's work of copying and the late start of the books. If they are addressed with a mechanism that passes the results of the daily closing every month in the import format for journal entries, and with the migration of the opening balances, the shop representative can complete the books for sales and purchases with one import a month and hand over the bookkeeping to the successor tax accountant.

1. With one import a month, the journal entries for sales, sales on credit, purchases, and cash overages and shortages can be completed without retyping (checked with the imports for January to March 2027).
2. The opening balances as of January 1, 2027 are complete, and the books continue without a break from January (checked with the finalization of the opening balances in March 2027).
3. The successor tax accountant can use the books for 2027 for the blue tax return (checked with the tax return for 2027 in March 2028).
4. With the monthly confirmation report, the successor tax accountant can check that the import results and the outstanding credit balances match, without opening the books (checked with the confirmation reports for January to March 2027).

## 3. Guiding principles

1. **Make the closing results the authoritative source**: The results of the daily closing in sales management are the authoritative source for the amounts of sales, sales on credit, and purchases, and they are not retyped in the bridge. This eliminates copying errors and makes it possible to trace from the books to the day of the closing.
2. **Import only once, and correct by reversing**: The cloud accounting service registers new journal entries at every import, and registered journal entries cannot be updated by an import. The same closing is imported only once, and an error is corrected with a reversing journal entry and a correct journal entry.
3. **Leave the books and tax return to the outside**: The cloud accounting service and the tax accountant take charge of the journal, trial balance, financial statements, and tax return, and the Kinuya system does not create them. This limits what is built to the bridge and the migration, and does not increase the work of the shop representative.
4. **People make the decisions**: The shop representative decides the mapping of accounts, the execution of the import, and whether the reconciliation passes, and checks the tax treatment with the tax accountant.

## 4. Intended outcomes

- After the closing of the month is done, the shop representative can receive the journal entries of the target month for sales, sales on credit, payments received for sales on credit, purchases, and cash overages and shortages as a file in the import format, and import them into the cloud accounting service at one time.
- The shop representative can compare the imported count and total amounts with the totals of the file, and record the reconciled closings. A closing in which an error is found can be corrected with a reversing journal entry and a correct journal entry.
- The opening balances as of January 1, 2027 (cash, deposits, sales on credit, unpaid amounts to wholesalers, merchandise, and owner's capital) can be migrated from the handwritten books and sales management to the cloud accounting service.
- For each month whose reconciliation is done, the shop representative can hand the successor tax accountant a confirmation report that brings together the import results, the list of corrections, and the reconciliation result of the outstanding credit balances.

The detailed scope and what is out of scope are handled in the [[specdojo:kinuya-accounting-prj-scope-sample|Project Scope]].

## 5. Expected benefits

The target values are initial hypotheses. The baseline for the work is determined in December 2026, when the shop representative measures the time taken for handwritten copying and month-end preparation. After the migration, the time taken for the import, reconciliation, confirmation report, and manual entry of payments, expenses, cash deposits, and withdrawals for the household is measured and compared, and the migration work is not included. Whether the books could be used for the blue tax return also depends on the tax system and the judgment of the successor tax accountant, so it is checked as a contribution. The finalized success assessment is managed in the [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]].

### 5.1. Initial-release indicators

In early February 2027, it is assessed whether the shop representative can create and import the file for January and finish the reconciliation. Use of the bridge starts with this first import. Trials before that are done in the books for the acceptance check (the common premises in the [[specdojo:kinuya-accounting-bac-sample|Business Acceptance Criteria]]).

| Viewpoint                | Indicator                                                                                                        | Target                                     | Measurement method                                                                                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Completion of the import | The count and total amounts matched in the import for January                                                    | Match (discrepancy of 0 entries and 0 yen) | The shop representative looks at the reconciliation result in the import log                                                                                                                                                                  |
| Retyping                 | Number of journal entries for sales and purchases for January that the shop representative entered again by hand | 0                                          | Immediately after the reconciliation, the shop representative counts the journal entries for sales and purchases for January that were entered manually in the cloud accounting service. Payments to wholesalers and expenses are not counted |

### 5.2. Short-term indicators

In April 2027, it is assessed whether, in the operation from January to March, the work decreased, the import took root, and the books with complete opening balances have continued without a break from January.

| Viewpoint            | Indicator                                                                                             | Initial target                                                     | Measurement method                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Work                 | Time that the shop representative spent on the accounting work of the month                           | 2 hours or less a month (revised after the baseline is determined) | The shop representative records the working time every month, and compares it with the value measured in December |
| Meeting the due date | Number of months whose reconciliation was done by the 10th of the month following the closing         | 3 out of 3 months                                                  | Look at the reconciliation date in the import log                                                                 |
| Monthly check        | Number of months for which the confirmation report was handed over by the 10th of the following month | 3 out of 3 months                                                  | Look at the date on which notice of the confirmation report was given                                             |
| Start of the books   | Date on which the opening balances, including merchandise and owner's capital, were finalized         | By March 29, 2027                                                  | Look at the date on which the opening balances were finalized in the migration record                             |

### 5.3. Medium- and long-term indicators

After the tax return for 2027 in March 2028, the contribution to the blue tax return is checked.

| Viewpoint                      | Indicator                                                                                 | Initial target | Measurement method                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Contribution to the tax return | Whether the successor tax accountant could use the books for 2027 for the blue tax return | Could be used  | Ask the successor tax accountant whether anything was missing from the books or had to be entered again, and record the answer |

## 6. Premises

The premises that will not change in this project are as follows.

- Sales management handles cash sales and sales on credit, and in the daily closing finalizes the sales, sales on credit, and the total of the purchases received on the day (purchase amount). It does not record payments to wholesalers. It does not handle cashless payment ([[specdojo:bac-sample|Business Acceptance Criteria for Cash Sales]]).
- Sales management is the authoritative source for the outstanding credit balance of each customer.
- The current tax accountant files the tax return for 2026 with the handwritten books as they are.

For this project to be viable, it depends on the following conditions.

- The cloud accounting service can import the journal as CSV. Only transactions of the current fiscal year can be imported, every import registers new journal entries, and registered journal entries cannot be updated by an import.
- The successor tax accountant checks the books from January 2027 onward in the cloud accounting service, and receives the monthly confirmation report in the folder shared between the shop and the successor tax accountant.
- The shop representative can take time for the import and reconciliation once a month.

Responsibility for decisions, the publication policy, and the selection policy are as follows. No AI agent is used in the business operations.

- The shop representative decides the mapping of accounts, the execution of the import and whether the reconciliation passes, and the finalization of the opening balances. The tax categories and the handling of the tax return are checked with the successor tax accountant.
- This document is a public example, and does not contain customer names, line items of sales on credit, or actual amounts. The amounts in the text are examples marked `_ASSUMPTION_`.
- Whether to adopt an additional request is decided against “Guiding principles” and “Criteria for deciding boundaries” in the scope.
- The product name is not given, and is written as “cloud accounting service”.
- _UNDECIDED_: The successor tax accountant decides the tax category to assign to transactions of a tax-exempt business during the alignment of the accounts in December 2026 (missing fact M-06 of the Fact Ledger, `PJR-KA03`).
