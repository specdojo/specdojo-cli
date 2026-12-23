---
specdojo:
  id: specdojo:kinuya-accounting-bps-advisor-report-sample
  type: flow
  status: draft
  rulebook: specdojo:bps-rulebook
  based_on:
    - specdojo:kinuya-accounting-cdfd-bridge-sample
    - specdojo:kinuya-accounting-br-receivable-check-sample
  translated_from:
    locale: ja
    source_hash: af646398b405234061ed59102117c1e289c3a504631755ef56085505f4d74fbe
    date: "2026-12-23"
---

# Business Process: Monthly Confirmation Report for the Tax Accountant

In response to the reconciliation of the monthly import, reconcile the outstanding credit balances, and deliver to the successor tax accountant a monthly confirmation report that summarizes the import results and corrections.

## 1. Overview

- Business purpose: To let the successor tax accountant confirm, month by month and without opening the books, the import results, the corrections, and that the outstanding credit balances match. On completion, one confirmation report for the target month has been delivered.
- Process area: P-04 Monthly confirmation report for the tax accountant ([[specdojo:kinuya-accounting-cdfd-bridge-sample|Bridge]]). The reconciliation event separates it from P-02.
- Intended audience: The shop representative carries it out, and the successor tax accountant uses the outcome.
- Main owner: Shop representative.
- Start point: When the import for the target month was reconciled.
- End point: When the shop representative placed the confirmation report in the shared folder and notified the successor tax accountant.
- Out of scope: The content of the check by the successor tax accountant and the response to the points raised, fixing the cause of a difference (corrections in [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]]), the line items of sales on credit by customer, and the balance of accounts payable (the entry count and totals include the purchase entries, but the balance is not compared).

## 2. Triggers

| Trigger ID | Occurrence                                                                                     | Source              | Information received                                   | Start condition                                                              | Handling when it does not hold                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `T-01`     | [[specdojo:kinuya-accounting-bes-import-reconciled-sample\|The Monthly Import Was Reconciled]] | Shop representative | Target month, file identification, reconciliation date | The confirmation report for the same target month has not been delivered yet | Not started. A repeated reconciliation after the delivery does not start it. If the reconciliation for the target month does not match, the event does not occur, and the content is included in the confirmation report created when the fix file matches. A month with nothing to import has no reconciliation, so the process is not started, and the month is included in the confirmation report for the next month |

## 3. Premises

- The opening balance of accounts receivable (sales on credit) has been entered. If not, stop at S-01 (E-01).
- _ASSUMPTION_: The folder shared between the successor tax accountant and the shop can be used. If not, stop at S-03 (E-02).

## 4. Inputs

| Input                                                      | Where it is obtained     | Purpose of use                                                 | Required | Authoritative source     |
| ---------------------------------------------------------- | ------------------------ | -------------------------------------------------------------- | -------- | ------------------------ |
| Import log                                                 | Bridge                   | Copying the reconciliation results and the list of corrections | Yes      | Import log               |
| Total outstanding credit balance in sales management       | Sales management         | Reconciliation of outstanding credit balances                  | Yes      | Sales management         |
| Month-end balance of accounts receivable (sales on credit) | Cloud accounting service | Reconciliation of outstanding credit balances                  | Yes      | Cloud accounting service |

## 5. Processing

| Step ID | CDFD process | Owner               | Input                                                                                                            | Activity / decision                                                                                                                                                                                                                                                                                                                                                                                             | Output / completion condition                                                                              | Exception |
| ------- | ------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------- |
| `S-01`  | `P-04-01`    | Shop representative | Total outstanding credit balance in sales management, month-end balance of accounts receivable (sales on credit) | Decide whether they match or not according to [[specdojo:kinuya-accounting-br-receivable-check-sample\|Reconciliation of Outstanding Credit Balances]]                                                                                                                                                                                                                                                          | A match, or a mismatch and the difference, has been determined                                             | `E-01`    |
| `S-02`  | `P-04-02`    | Shop representative | Import log, reconciliation result of the outstanding credit balances                                             | Put the following into one report: the entry count, totals, and reconciliation result of each file imported after the previous confirmation report; the list of corrections and reversals (closing date, version, and difference in amount); out-of-year corrections; months that ended with nothing to import; and the reconciliation result of the outstanding credit balances. Do not include customer names | The monthly confirmation report has been created                                                           | -         |
| `S-03`  | `P-04-02`    | Shop representative | Monthly confirmation report                                                                                      | Place it in the shared folder and notify the successor tax accountant. If the outstanding credit balances do not match, add a statement that the cause is being investigated                                                                                                                                                                                                                                    | The date on which the successor tax accountant was notified is recorded in the monthly confirmation report | `E-02`    |

Proceed to S-02 and S-03 even when S-01 is a mismatch, because reporting a mismatch is also part of the purpose of the confirmation report.

## 6. Outputs

| Output                                        | Recipient                | Condition for finalization                                             | Authoritative source        | Subsequent processing                                                                                                                     |
| --------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Monthly confirmation report (match)           | Successor tax accountant | Notified in S-03                                                       | Monthly confirmation report | Raises [[specdojo:kinuya-accounting-bes-advisor-report-sent-sample\|The Monthly Confirmation Report Was Delivered to the Tax Accountant]] |
| Monthly confirmation report (with a mismatch) | Successor tax accountant | Notified in S-03 with a statement that the cause is being investigated | Monthly confirmation report | Raises the same event. The shop representative investigates the cause of the difference and fixes it with a correction in the next month  |

## 7. Exceptions and alternative paths

| Exception ID | Target step | Detection condition                                                                                                                                                                                                                               | Stopping range                                            | Owner               | Handling                                                                                                                       | Condition to resume / alternative outcome                                                                                                                                                                                                                                                     |
| ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E-01`       | `S-01`      | [[specdojo:kinuya-accounting-br-receivable-check-sample\|Reconciliation of Outstanding Credit Balances]] made no decision (Z-01 no closing, Z-02 not reconciled, Z-03 no opening balance, or Z-04 a balance cannot be obtained, in that document) | S-01 to S-03. Do not create the report, and do not notify | Shop representative | Record the target month and the ID of the reason in the work record, and first complete the next action shown in that document | When the reason is resolved, start over from S-01; when a match or mismatch is determined, proceed to S-02                                                                                                                                                                                    |
| `E-02`       | `S-03`      | The report cannot be placed in the shared folder                                                                                                                                                                                                  | S-03                                                      | Shop representative | Treat the report as not delivered, notify the successor tax accountant of the delay, and make the shared folder usable         | When the report can be placed in the shared folder, resume from S-03. If the folder cannot be made usable, decide on another way of delivery with the successor tax accountant, and deliver the report after changing the end point of this document and the definition of the delivery event |

## 8. Verification and acceptance viewpoints

| Viewpoint              | Input condition                                                                                                              | Expected business outcome                                                                                                                      | Verifiable record                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Normal case            | The January file has been reconciled, and the outstanding credit balances match at 25,800 yen                                | A report showing an entry count of 50, a total of 831,680 yen, and matching outstanding credit balances is delivered                           | Monthly confirmation report                                         |
| Conditional (mismatch) | The outstanding credit balance is 25,800 yen in sales management and 25,200 yen in the books                                 | A report showing the difference of +600 yen and a statement that the cause is being investigated is delivered                                  | Monthly confirmation report                                         |
| E-01 (stop)            | The outstanding credit balances for January were compared while accounts receivable (sales on credit) had no opening balance | The process stops at S-01, and neither a report nor a notification date is recorded. The target month 2027/01 and the reason Z-03 are recorded | Work record of the shop representative                              |
| E-01 (resume)          | After the stop, the opening balance of 23,400 yen was entered, and the process was started over from S-01                    | One January report showing matching outstanding credit balances (difference of 0 yen) is delivered                                             | Monthly confirmation report, work record of the shop representative |
| E-02                   | The January report cannot be placed in the shared folder                                                                     | No notification date is recorded. After the shared folder becomes usable, the same report is delivered in S-03                                 | Monthly confirmation report, work record of the shop representative |
