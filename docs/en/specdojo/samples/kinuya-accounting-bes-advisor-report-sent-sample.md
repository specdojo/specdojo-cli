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
    source_hash: 37fde63a9e96e8a3874243a0dea7778ee2255a7cd09bcaa71b6d85877a2b72d2
    date: "2026-12-23"
---

# Business Event: The Monthly Confirmation Report Was Delivered to the Tax Accountant

To avoid confusing the creation of the confirmation report with the state in which the successor tax accountant can receive it, define the fact that the shop representative delivered the monthly confirmation report to the successor tax accountant. This definition is usable if it lets readers decide which fact, and at what time, is used to assess “delivered by the 10th of the following month” in the success criteria.

The higher-level business event list (`bes-index-accounting`) has not been created. The corresponding event in the list will be checked when the list is created.

## 1. What happened

The shop representative placed the monthly confirmation report for one target month in the shared folder and notified the successor tax accountant. One occurrence is one notification of the report for one target month.

The state in which the report has only been created, and the fact that the successor tax accountant checked the content, are not included. The check by the successor tax accountant is the business of the successor tax accountant and is out of scope of this event.

The shop representative approves the business definition, and the successor tax accountant agrees to the way of delivery. Before the report for January 2027 is delivered, record the approval date and the agreement in the acceptance check record.

## 2. When it happened

The point at which the shop representative notified the successor tax accountant in S-03 of [[specdojo:kinuya-accounting-bps-advisor-report-sample|Monthly Confirmation Report for the Tax Accountant]]. It is not the point at which the report was merely placed in the shared folder.

## 3. Who / what

| Starting point category | Requesting party         | Party that establishes the fact | Responsibilities and differences of each party                                                                               |
| ----------------------- | ------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Person                  | Successor tax accountant | Shop representative             | The successor tax accountant asks for a report each month, and the shop representative places it and notifies the accountant |

## 4. Conditions for occurrence

- The import for the target month has been reconciled, and the reconciliation of outstanding credit balances returned a result of match or mismatch ([[specdojo:kinuya-accounting-br-receivable-check-sample|Reconciliation of Outstanding Credit Balances]]).
- Conditions under which it does not occur: a month with nothing to import, a case in which the reconciliation made no decision, and a case in which the report could not be placed in the shared folder. Investigating and fixing the cause of a mismatch is delegated to the corrections that the shop representative makes in the creation of the monthly journal file.

## 5. Factual data

| Item                                                    | Business meaning                                                                  | Condition under which it is needed |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------- |
| Target month                                            | The month that the report covers                                                  | Always                             |
| File identification                                     | The reconciled file that was the starting point. For a year-end fix, the fix file | Always                             |
| Reconciliation result of the outstanding credit balance | Match, or mismatch and the difference (yen)                                       | Always                             |
| Notification date                                       | The date compared with the deadline in the success criteria                       | Always                             |

The file identification correlates this event with [[specdojo:kinuya-accounting-bes-import-reconciled-sample|The Monthly Import Was Reconciled]]. Customer names and the outstanding credit balance of each customer are not included. The physical format is defined in the data model (`dm-accounting`, not created).
