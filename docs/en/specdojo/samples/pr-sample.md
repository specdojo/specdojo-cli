---
specdojo:
  id: specdojo:pr-sample
  type: project
  status: draft
  rulebook: specdojo:pr-rulebook
  translated_from:
    locale: ja
    source_hash: 0f5de26df205f3ffdaf2221154d1f692c40628b48bbc23e2736e1597076dc356
    date: "2026-12-28"
---

# Kinuya Candy Shop Sales Management System Development: Progress Report (Period Ending 2026-04-19)

This is the weekly progress report for the development of the Kinuya Candy Shop sales management system. It summarizes the results of the period, and refers to risks, issues, and pending decisions by the IDs of their register tickets.

## 1. Reporting period

- 2026-04-13 to 2026-04-19 (from the day after 2026-04-12, the end date of the previous report)

## 2. Completed items

The following table maps the work completed in the period to the schedule task IDs with which the completion can be confirmed.

| No. | Content                                                                                                                                                                                                                                         | Basis ID                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | Finalized the proposed revision of the rules for deciding on inventory replenishment. Set the replenishment points of the 20 popular products covered by the stockout reduction (a 50% reduction in monthly stockouts).                         | `T-LAUNCH-br-stock-replenishment-010` |
| 2   | Recorded stockouts daily on all 5 business days. The 9 stockouts of the 20 target products in the period are an interim record, and the baseline for the stockout reduction is decided from the total of the one month before operation starts. | `T-LAUNCH-opr-stockout-record-010`    |
| 3   | Finalized the wording of the stockout alert that gives notice in the shop of products that have reached the replenishment point. It shows 3 items: product name, current inventory quantity, and replenishment point.                           | `T-LAUNCH-uis-stockout-alert-010`     |

## 3. Items in progress

For each piece of work not yet completed, the following table shows its progress (as an amount that can be checked), whether it is delayed, and when it is expected to be completed.

| No. | Content                                                                                                                                                                                                                                                                                                                                                                                                   | Basis ID                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1   | Drafting the revision of the register closing procedure (3 of 5 sections written). No delay. Expected to be completed on 2026-04-22.                                                                                                                                                                                                                                                                      | `T-LAUNCH-opr-register-closing-010` |
| 2   | Drafting a proposal to merge the 4 fields duplicated between the sales record form and the inventory check form (date, product code, quantity, and the role that filled in the form) into a single daily report form (the format of 2 of the 4 fields is finalized). Delayed by 2 days, waiting for the entry example of the inventory check form to be replaced. Expected to be completed on 2026-04-23. | `T-LAUNCH-bds-daily-report-010`     |

## 4. Risks and issues

The influence was judged on the following 3 levels.

- `High`: The due date or the scope cannot be kept
- `Medium`: Recovery is possible within the due date, but a response is needed
- `Low`: Monitoring alone is enough

The following table maps the risks and issues identified in the period to the tickets that are their authoritative sources.

| Category | Content                                                                                                                                                                                                                                              | Influence | Response                                                                                                                                          | Ticket ID  |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Risk     | Stockout data is entered late and is not in time for the replenishment decision on the morning of the next business day, and stockouts of the 20 target products increase                                                                            | Medium    | Standardize the entry deadline at 16:00, and have anyone whose entry will be late contact the `PM` within the same day.                           | `PJR-KP21` |
| Issue    | The person responsible for replenishment has not been decided for 6 of the 20 target products (4 seasonal products and 2 products whose supplier is undecided), so nobody is in charge of ordering them even when they reach the replenishment point | Medium    | The `PO` decides the person responsible for replenishment of each of the 6 products by 2026-04-21. The pending decision is tracked in `PJR-KP23`. | `PJR-KP22` |

## 5. Next period plan

The following table shows the work to do in the next period (2026-04-20 to 2026-04-26), with its owner and due date. Matters that need a decision are shown by their ticket IDs.

| No. | Content                                                                                                                | Owner | Due date   |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| 1   | Ask for a decision on the persons responsible for replenishment of the 6 products not yet decided (`PJR-KP23`)         | `PM`  | 2026-04-21 |
| 2   | Write the remaining 2 sections of the revision of the register closing procedure (`T-LAUNCH-opr-register-closing-010`) | `BA`  | 2026-04-22 |
| 3   | Finalize the format of the remaining 2 fields of the daily report form (`T-LAUNCH-bds-daily-report-010`)               | `BA`  | 2026-04-23 |
| 4   | Aggregate the entry times of stockout data, and check the number of entries made after 16:00 (`PJR-KP21`)              | `OPS` | 2026-04-24 |
