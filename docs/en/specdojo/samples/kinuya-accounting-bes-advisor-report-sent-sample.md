---
specdojo:
  id: specdojo:kinuya-accounting-bes-advisor-report-sent-sample
  type: requirement
  status: draft
  rulebook: specdojo:bes-rulebook
  based_on:
    - specdojo:kinuya-accounting-bps-advisor-report-sample
  translated_from:
    locale: ja
    source_hash: 6ff0589e40ab02c516e9443182009aec5132a4edc1d04f763b6eb9dbaeb0c5a9
    date: "2026-12-29"
---

# Business Event: The Monthly Confirmation Report Was Delivered to the Tax Accountant

To avoid confusing the creation of the confirmation report with the state in which the successor tax accountant can receive it, define the fact that the shop representative delivered the monthly confirmation report to the successor tax accountant. This definition is usable if it lets readers decide the point in time whose fact is used to assess “delivered by the 10th of the following month” in the success criteria.

_UNDECIDED_: The higher-level business event list (`bes-index-accounting`) has not been created, so this event has not been checked against the corresponding event in the list. For the time being, judge occurrences by the boundaries in “What happened” and “When it happened” of this document. When the list is created, compare this event with the corresponding event, and revise the same chapters of this document if the boundary or the point in time differs.

## 1. What happened

The shop representative placed the monthly confirmation report for one target month in the shared folder and notified the successor tax accountant. One occurrence is one notification of the report for one target month.

The state in which the report has only been created, and the fact that the successor tax accountant checked the content, are not included. The check by the successor tax accountant is the business of the successor tax accountant and is out of scope of this event.

## 2. When it happened

The point at which the shop representative notified the successor tax accountant in S-03 of [[specdojo:kinuya-accounting-bps-advisor-report-sample|Monthly Confirmation Report for the Tax Accountant]]. It is not the point at which the report was merely placed in the shared folder.

## 3. Who / what

| Starting point category | Requesting party         | Party that establishes the fact | Responsibilities and differences of each party                                                                               |
| ----------------------- | ------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Person                  | Successor tax accountant | Shop representative             | The successor tax accountant asks for a report each month, and the shop representative places it and notifies the accountant |

## 4. Conditions for occurrence

- The import for the target month has been reconciled, and the reconciliation of outstanding credit balances returned a result of match or mismatch ([[specdojo:kinuya-accounting-br-receivable-check-sample|Reconciliation of Outstanding Credit Balances]]).
- Conditions under which it does not occur: a month with nothing to import, a case in which the reconciliation made no decision, a case in which the report could not be placed in the shared folder, and a case in which the target month was reconciled again after its report had been delivered (a reconciliation after the delivery does not start `T-01` of [[specdojo:kinuya-accounting-bps-advisor-report-sample|Monthly Confirmation Report for the Tax Accountant]]). The shop representative investigates the cause of a mismatch, and the fix is delegated to the corrections in the creation of the monthly journal file if the monthly entries are the cause, or to entering the opening balances again in the migration plan if the opening balances are the cause.

## 5. Factual data

| Item                                                    | Business meaning                                                                  | Condition under which it is needed |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------- |
| Target month                                            | The month that the report covers                                                  | Always                             |
| File identification                                     | The reconciled file that was the starting point. For a year-end fix, the fix file | Always                             |
| Reconciliation result of the outstanding credit balance | Match, or mismatch and the difference (yen)                                       | Always                             |
| Notification date                                       | The date compared with the deadline in the success criteria                       | Always                             |

The file identification correlates this event with [[specdojo:kinuya-accounting-bes-import-reconciled-sample|The Monthly Import Was Reconciled]]. Customer names and the outstanding credit balance of each customer are not included. The physical format is defined in the business data dictionary (`bdd-accounting`, not created).

| Confirmation example | Situation                                                                                                                                                                                             | Occurrence                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1                    | The January report was placed in the shared folder, and the successor tax accountant was notified                                                                                                     | Once                                               |
| 2                    | The January report was placed in the shared folder, but the successor tax accountant has not been notified yet                                                                                        | Does not occur                                     |
| 3                    | The January file did not match, the February file, which includes the fix, matched, and the successor tax accountant was then notified of the February report, which also shows the result of January | Once, for February (it does not occur for January) |
| 4                    | The December file did not match, the December fix file matched, and the successor tax accountant was then notified of the December report                                                             | Once, for December                                 |
| 5                    | After the notification of the January report, January was reconciled once more                                                                                                                        | Does not occur again                               |
