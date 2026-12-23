---
specdojo:
  id: specdojo:kinuya-accounting-br-journal-mapping-sample
  type: rule
  status: draft
  rulebook: specdojo:br-rulebook
  based_on:
    - specdojo:kinuya-accounting-cdfd-bridge-sample
  translated_from:
    locale: ja
    source_hash: dda85a87b14b05ceb127e0ed0a6aed3830fa1af8e0a64880717b35ba370369fc
    date: "2026-12-23"
---

# Conversion from Closing Results to Journal Entries

Define the rules for converting the result of one daily closing in sales management into the journal entries to import into the cloud accounting service.

## 1. Overview

- Business value: To enter the closing amounts in the books without retyping them, and to make it possible to trace an entry in the books to the date and category of the closing (BV-01 and BV-03 of [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]]).
- Users and situations of application: When the shop representative creates the monthly journal file (P-01-01 of [[specdojo:kinuya-accounting-cdfd-bridge-sample|Bridge]], and P-01-02, which creates the correct entries for a correction). The premise is that the closing is finalized in sales management.
- Scope of application: One closing (a closing date and a closing version) whose closing date is January 1, 2027 or later.
- Out of scope: Which closings to include in the file, and whether to create reversal entries ([[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]]). Entries for payments to wholesalers and expenses (sales management has no record of them, so the shop representative enters them in the cloud accounting service. A payment is entered as “Accounts payable / Cash or Ordinary deposits”).

## 2. Inputs

| Input                 | Conceptual data / field                                                                                                                                           | Purpose of use                                      | Applicability and missing-value handling                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daily closing result  | Closing date, closing version (an integer starting from 1)                                                                                                        | Used for the transaction date and the description   | Required. If missing, undecidable (X-01)                                                                                                                                                                       |
| Daily closing result  | Total of each category (cash sales, credit sales, credit payments received, and purchases; yen, an integer of 0 or more)                                          | Used for the amounts of the entries                 | Required. If even one is missing, the whole closing is undecidable (X-01). 0 yen is not a missing value. Purchases is the total purchase amount of the goods received on the closing date, whether paid or not |
| Daily closing result  | Cash overage or shortage (whether it is an overage, a shortage, or none, and the amount; yen; an integer of 1 or more for an overage or shortage, and 0 for none) | Used for the entry for the cash overage or shortage | Required. If missing, X-01; if out of range, X-03; if over 1,000 yen, X-04. _ASSUMPTION_: Sales management counts the cash on hand at the closing and finalizes the overage or shortage                        |
| Account mapping table | Account, subaccount, and tax category in the cloud accounting service for each business account                                                                   | Replacing account names and tax categories          | Required. If the business account or its tax category is not in the table, undecidable (X-02)                                                                                                                  |

## 3. Rules (decisions / calculations)

### 3.1. Decision rules

Apply the rules in the following order.

- **M-01 Unit of entries**: For one closing, create one single-line entry for each category in the table of M-02 whose amount is 1 yen or more. Do not create an entry for a category whose amount is 0 yen.
- **M-02 Debit and credit**: Use the following business accounts for each category. Follow the account mapping table to replace a business account with the account, subaccount, and tax category in the cloud accounting service.

| Category                 | Debit                                             | Credit                                            |
| ------------------------ | ------------------------------------------------- | ------------------------------------------------- |
| Cash sales               | Cash                                              | Sales                                             |
| Credit sales             | Accounts receivable (subaccount: sales on credit) | Sales                                             |
| Credit payments received | Cash                                              | Accounts receivable (subaccount: sales on credit) |
| Purchases                | Purchases                                         | Accounts payable                                  |
| Cash shortage            | Miscellaneous losses                              | Cash                                              |
| Cash overage             | Cash                                              | Miscellaneous income                              |

Make the same entry for purchases paid in cash and for those paid at the end of the month. This is because the closing result does not distinguish how payment is made, and going through accounts payable avoids duplicating the payment entries that the shop representative enters.

_ASSUMPTION_: The accounts in M-02 are assumed to be the common ones in the books of a sole proprietorship. The successor tax accountant checks them in the account alignment of December 2026, and the table is corrected if they change.

- **M-03 Transaction date**: Use the closing date. Do not use the date on which the import is processed or the last day of the month.
- **M-04 Transaction No.**: Assign one serial number, starting from 1 in each file, to each entry. Arrange the entries in the order of closing date, then in the order of version for the same date, then from the top of the table of M-02 for the same version. Do not create compound entries.
- **M-05 Description**: Arrange “closing”, “closing date”, “version”, and “category” in this order (e.g. `締め 2027/01/05 版1 現金売上`, meaning closing, 2027/01/05, version 1, cash sales). Do not exceed 200 characters. Do not include customer names or wholesaler names.
- **M-06 Amount**: Use the category totals and the overage or shortage amount of the closing as they are, in yen, without rounding.
- **M-07 Large overage or shortage**: For a closing whose overage or shortage exceeds 1,000 yen, create the entries and also return a needs confirmation result (X-04).

_ASSUMPTION_: 1,000 yen is assumed as the upper limit of what can happen by giving the wrong change. The shop representative revises it after looking at the overages and shortages of January to March 2027.

### 3.2. Decision examples

Premises: The account mapping table has all the accounts and tax categories of M-02. The file is created from one closing only. The amounts are `_ASSUMPTION_` examples.

| Example | Inputs and premises                                                                                                                               | Applied rules | Expected result                                                                                                                                                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| J-01    | 2027/01/05 version 1. Cash sales 18,400 yen, credit sales 1,200 yen, credit payments received 800 yen, purchases 36,000 yen, cash shortage 30 yen | M-01 to M-06  | 5 entries. Cash/Sales 18,400, Accounts receivable (sales on credit)/Sales 1,200, Cash/Accounts receivable (sales on credit) 800, Purchases/Accounts payable 36,000, Miscellaneous losses/Cash 30. All transaction dates are 2027/01/05, the transaction Nos. are 1 to 5 in this order, and both the debit total and the credit total are 56,430 yen |
| J-02    | 2027/01/06 version 1. Cash sales 21,000 yen, credit sales 0 yen, credit payments received 0 yen, purchases 0 yen, no overage or shortage          | M-01          | 1 entry (Cash/Sales 21,000). No entry is created for the categories of 0 yen or for no overage or shortage                                                                                                                                                                                                                                          |
| J-03    | 2027/01/07 version 1. Cash sales 19,500 yen, cash overage 20 yen, others 0 yen                                                                    | M-01, M-02    | 2 entries (Cash/Sales 19,500, Cash/Miscellaneous income 20)                                                                                                                                                                                                                                                                                         |
| J-04    | 2027/01/08 version 1. The total of purchases is missing (there is no record of 0 yen either)                                                      | X-01          | Undecidable. No entry of this closing is created (cash sales alone is not created first)                                                                                                                                                                                                                                                            |
| J-05    | 2027/01/09 version 1. Cash overage 10 yen while the account mapping table has no “Miscellaneous income”                                           | X-02          | Undecidable. “Miscellaneous income” is returned as the account with no mapping                                                                                                                                                                                                                                                                      |
| J-06    | 2027/01/12 version 1. Cash sales 17,000 yen, cash shortage −50 yen, others 0 yen                                                                  | X-03          | Undecidable. The invalid field “cash shortage” and the condition “an integer of 1 or more” are returned, and no entry is created                                                                                                                                                                                                                    |
| J-07    | 2027/01/13 version 1. Cash sales 22,000 yen, cash shortage 1,200 yen, others 0 yen                                                                | M-01, M-07    | 2 entries (Cash/Sales 22,000, Miscellaneous losses/Cash 1,200) and needs confirmation. If the shortage is exactly 1,000 yen, needs confirmation is not returned                                                                                                                                                                                     |
| J-08    | 2027/01/15 version 1. Cash sales 20,000 yen, purchases 12,000 yen (paid to the wholesaler in cash), others 0 yen                                  | M-01, M-02    | 2 entries (Cash/Sales 20,000, Purchases/Accounts payable 12,000). No payment entry is created                                                                                                                                                                                                                                                       |
| J-09    | 2027/01/16 version 1. Cash sales −100 yen, cash shortage 1,200 yen, others 0 yen                                                                  | X-03          | Undecidable. The invalid field “cash sales” is returned. Even though the shortage exceeds 1,000 yen, neither the entries nor needs confirmation is returned                                                                                                                                                                                         |

## 4. Outputs

| Output             | Meaning, unit, or category                                                                                                                                                                                                         | Consumer                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Entries            | Transaction date, transaction No., debit account and subaccount, credit account and subaccount, amount (yen), tax category, and description                                                                                        | Decision on entries to include in the monthly import, P-01-03      |
| Needs confirmation | Closing date, version, and amount of a closing whose overage or shortage exceeded 1,000 yen. Returned together with the entries                                                                                                    | Shop representative (checks it before the finalization in P-01-03) |
| No entries         | A closing in which all categories are 0 yen and there is no overage or shortage. A normal result                                                                                                                                   | Decision on entries to include in the monthly import               |
| Undecidable        | The IDs of the applicable reasons, and the missing fields (X-01), the account or tax category with no mapping (X-02), or the invalid field and the condition it does not meet (X-03). The entries of that closing are not returned | Shop representative (E-01-01 and E-01-02 of P-01-01)               |

## 5. Exceptions / abnormal cases

If more than one of X-01 to X-03 applies, return all the applicable reasons. If even one of X-01 to X-03 applies, undecidable takes precedence, and the entries and needs confirmation are not returned even when X-04 applies.

| ID   | Situation                                                                                                                                                                                                             | Handling                                                                                          | User's next action                                                                                                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X-01 | One of the closing date, version, category totals, and overage or shortage is missing                                                                                                                                 | Treat the closing as undecidable, and do not return entries                                       | The shop representative checks the closing in sales management. When the closing is corrected, decide again with the new version                                                                    |
| X-02 | A business account or its tax category is not in the account mapping table                                                                                                                                            | Treat the closing as undecidable, and return the account with no mapping                          | The shop representative adds the account or tax category in the revision of the account mapping table (P-05-01), and decides again after the confirmation by the successor tax accountant           |
| X-03 | A category total or the overage or shortage amount is negative or not an integer. Or the type of the overage or shortage does not agree with the amount (0 yen for an overage or shortage, or 1 yen or more for none) | Treat the closing as undecidable, and return the invalid field and the condition it does not meet | The shop representative corrects the returned field in sales management, and decides again with the new version                                                                                     |
| X-04 | The overage or shortage exceeds 1,000 yen                                                                                                                                                                             | Continue the decision, and return the entries and needs confirmation                              | The shop representative checks the record of the cash on hand at the closing. If it is wrong, correct it in sales management, and decide again with the new version. If it is right, finalize as is |

## 6. Notes / future issues

| Open question                                                                                                                                                                                                | Who is asked to decide   | Decision timing                    | Downstream impact and basis needed                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: The tax category to assign to transactions of a tax-exempt business                                                                                                                             | Successor tax accountant | Account alignment in December 2026 | The values of the tax categories in the account mapping table. Until decided, the result is X-02, and the entries of J-01 to J-03, J-07, and J-08 cannot be returned                |
| _ASSUMPTION_: Cash overages and shortages are processed as miscellaneous income and miscellaneous losses                                                                                                     | Successor tax accountant | Same as above                      | The table of M-02 and the expected results of J-01, J-03, and J-07                                                                                                                  |
| _ASSUMPTION_: For a return to or a discount from a wholesaler, the purchase amount of the original receiving date is corrected in sales management, and it becomes a new version of the closing of that date | Shop representative      | Account alignment in December 2026 | It can be fixed as a correction by a reversal. If the purchase amount on the date of the return becomes negative, the conversion stops at X-03, and a category for returns is added |

This document is not approved, and cannot be used for the production import yet. It can be approved when the successor tax accountant has decided the tax categories and the accounts of M-02, and the shop representative has confirmed that every row of the account mapping table has a tax category and a confirmation date. Even before then, the rules other than those for tax categories may be checked with the decision examples.
