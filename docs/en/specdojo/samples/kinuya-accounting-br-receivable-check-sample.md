---
specdojo:
  id: specdojo:kinuya-accounting-br-receivable-check-sample
  type: rule
  status: draft
  rulebook: specdojo:br-rulebook
  based_on:
    - specdojo:kinuya-accounting-cdfd-bridge-sample
  translated_from:
    locale: ja
    source_hash: 3e3a348df2d4dfefeee04d7f0f1c06f7e9d8ad551ab12293ba67826703b2aa42
    date: "2026-12-24"
---

# Reconciliation of Outstanding Credit Balances

At the end of the month, decide whether the total outstanding credit balance in sales management matches the balance of accounts receivable (sales on credit) in the cloud accounting service.

## 1. Overview

- Business value: To let the successor tax accountant confirm each month that the accounts receivable in the books agree with the sales on credit in sales management (BV-04 of [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]]). Differences are found every month, so there is no need to trace back their causes at year-end.
- Users and situations of application: When the shop representative creates the monthly confirmation report (P-04-01 of [[specdojo:kinuya-accounting-cdfd-bridge-sample|Bridge]]). The premise is that the import for the target month has been reconciled.
- Scope of application: The month-end balance of one target month, January 2027 or later.
- Out of scope: How to investigate and fix the cause of a difference (a decision of the shop representative; if the monthly entries are the cause, fix it by a correction in [[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]], and if the opening balance is the cause, enter the opening balance again according to “Post-migration hypercare policy” in the [[specdojo:kinuya-accounting-mip-index-sample|Migration Plan]]). Reconciliation of the balance of each customer (business of sales management). The balance of accounts payable (not reconciled, because sales management has no record of payments).

## 2. Inputs

| Input                                                      | Conceptual data / field                                                                                                                                                                                                                                                                                                                                             | Purpose of use                   | Applicability and missing-value handling                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whether the closing on the last business day exists        | Whether the daily closing on the last business day of the target month (for a month with no business days, the business day before it) is finalized in sales management                                                                                                                                                                                             | Premise of the decision          | Required. If it is not finalized, make no decision (Z-01)                                                                                                             |
| Total outstanding credit balance in sales management       | Total outstanding credit balance of all customers on the last day of the target month (yen). It is the balance after the closing on the last business day (for a month with no business days, the business day before it); if there is a closing of a later non-business day up to the last day of the month, include its credit sales and credit payments received | One side of the comparison       | Required. If it cannot be obtained, do not regard it as 0 yen; make no decision (Z-04)                                                                                |
| Month-end balance of accounts receivable (sales on credit) | Balance of accounts receivable (subaccount: sales on credit) in the cloud accounting service on the last day of the target month (yen)                                                                                                                                                                                                                              | The other side of the comparison | Required. The shop representative reads it after the reconciliation of the target month. If it cannot be obtained, do not regard it as 0 yen; make no decision (Z-04) |
| Reconciliation result of the import for the target month   | Whether the last file of the target month (including a year-end fix) has been reconciled                                                                                                                                                                                                                                                                            | Premise of the decision          | Required. If it has not been reconciled, make no decision (Z-02)                                                                                                      |
| Whether the opening balance has been entered               | Whether the opening balance of accounts receivable (sales on credit) has been entered                                                                                                                                                                                                                                                                               | Premise of the decision          | Required. If it has not been entered, make no decision (Z-03)                                                                                                         |

## 3. Rules (decisions / calculations)

### 3.1. Decision rules

- **R-01 Premises**: Decide only when the closing on the last business day (for a month with no business days, the business day before it) is finalized, the import for the target month has been reconciled, the opening balance of accounts receivable (sales on credit) has been entered, and both balances have been obtained.
- **R-02 Difference**: Difference = total outstanding credit balance in sales management − month-end balance of accounts receivable (sales on credit). Use the balances on the last day of the target month for both, and compare in yen, without rounding.
- **R-03 Result**: If the difference is 0 yen, the result is a match; if it is other than 0 yen, the result is a mismatch, and return the difference with its sign. Do not set a tolerance, because the outstanding credit balance is the closing total itself and no fractions arise.

### 3.2. Decision examples

Premises: The opening balance of accounts receivable (sales on credit) is 23,400 yen. In January, credit sales are 12,000 yen and credit payments received are 9,600 yen. The amounts are `_ASSUMPTION_` examples.

| Example | Inputs and premises                                                                                                                                                                                                                                                                                                                                              | Applied rules | Expected result                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------- |
| N-01    | Outstanding credit balance in sales management at the end of January 25,800 yen, balance of accounts receivable (sales on credit) at the end of January 25,800 yen                                                                                                                                                                                               | R-01 to R-03  | Match (difference of 0 yen)                                                                   |
| N-02    | Sales management 25,800 yen, accounts receivable (sales on credit) 25,200 yen                                                                                                                                                                                                                                                                                    | R-02, R-03    | Mismatch (difference of +600 yen)                                                             |
| N-03    | The reconciliation of the January import remains a mismatch                                                                                                                                                                                                                                                                                                      | R-01          | No decision (Z-02)                                                                            |
| N-04    | Sales management 25,800 yen, accounts receivable (sales on credit) 26,400 yen                                                                                                                                                                                                                                                                                    | R-02, R-03    | Mismatch (difference of −600 yen)                                                             |
| N-05    | The closing on the last business day, 1/30, is not finalized, and the January import has not been done either. The opening balance of accounts receivable (sales on credit) has not been entered either                                                                                                                                                          | R-01          | No decision (Z-01, Z-02, and Z-03 are all returned)                                           |
| N-06    | The premises are met, and only the balance of accounts receivable (sales on credit) at the end of January cannot be obtained                                                                                                                                                                                                                                     | R-01          | No decision (Z-04). It is not treated as a difference of 25,800 yen                           |
| N-07    | In addition to the January amounts in the premises, there is a closing on the non-business day 1/31, after the last business day 1/30, with credit sales of 500 yen. This closing has also been reconciled. Outstanding credit balance in sales management on 1/31 26,300 yen, balance of accounts receivable (sales on credit) at the end of January 26,300 yen | R-01 to R-03  | Match (difference of 0 yen). It is not compared with the 25,800 yen after the closing of 1/30 |
| N-08    | February has no business days and no closings of non-business days, and only a fix for a January purchase has been imported and reconciled. Outstanding credit balance after the closing of the previous business day, 1/30, 25,800 yen, balance of accounts receivable (sales on credit) at the end of February 25,800 yen                                      | R-01 to R-03  | Match (difference of 0 yen)                                                                   |

## 4. Outputs

| Output      | Meaning, unit, or category                                                                       | Consumer                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Match       | Difference of 0 yen                                                                              | Monthly confirmation report (P-04-02)                                              |
| Mismatch    | Difference (yen, with a sign; positive means that sales management is larger)                    | Monthly confirmation report, investigation of the cause by the shop representative |
| No decision | The reasons why the premises are not met (all that apply of Z-01 to Z-04). No result is returned | Shop representative                                                                |

## 5. Exceptions / abnormal cases

| ID   | Situation                                                                                                                        | Handling         | User's next action                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Z-01 | There is no closing on the last business day of the target month (for a month with no business days, the business day before it) | Make no decision | The shop representative finalizes the closing in sales management                                                                          |
| Z-02 | The import for the target month has not been reconciled                                                                          | Make no decision | The shop representative decides after finishing the reconciliation                                                                         |
| Z-03 | The opening balance of accounts receivable (sales on credit) has not been entered                                                | Make no decision | The shop representative decides after finishing step 3 of [[specdojo:kinuya-accounting-dmd-opening-balance-sample\|Data Migration Design]] |
| Z-04 | None of Z-01 to Z-03 applies, but the balance in sales management or the cloud accounting service cannot be obtained             | Make no decision | The shop representative reads again the balance that could not be obtained, and then decides                                               |

## 6. Notes / future issues

None.
