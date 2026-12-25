---
specdojo:
  id: specdojo:bps-sample
  type: flow
  status: draft
  rulebook: specdojo:bps-rulebook
  translated_from:
    locale: ja
    source_hash: 88af485784e2ad36884e1bc33e20722a0fc74142281079e1cc42e08683f5839e
    date: "2026-12-25"
---

# Finalizing the Replenishment Request

In response to inventory falling below the replenishment criteria, the shop representative decides what to replenish and the request quantity, and hands over the approved replenishment request in a state in which the purchasing group can refer to it.

## 1. Overview

- Business purpose: To reduce stockouts of popular products, turn products that fell below the replenishment criteria into replenishment requests without relying on the memory of the shop representative, and pass them to the purchasing group without omissions.
- Process area: Replenishment decision (`P-06`) of the inventory group (`cdfd-inventory`). The inventory check (`P-05`) of the same inventory group is a flow that keeps the current inventory in a state in which it can be checked from the quantity sold and the received quantity. This document covers the flow that starts when the sellable quantity falls below the replenishment criteria (reorder point) in the inventory record kept by `P-05`, and the flow that reconsiders a replenishment request returned by the purchasing group. The sellable quantity is the inventory quantity minus the reserved units; follow the [[specdojo:br-sample|Inventory Shortage Decision]] for the calculation.
- Intended audience: Shop representative (decision and approval), developer and peer reviewer (use this document as input to the subsequent functional design and acceptance scenarios)
- Main owner: Shop representative
- Start point: When `T-01` or `T-02` is received
- End point: When one of the items in “Outputs” meets its condition for finalization. A replenishment request that has been approved but not yet handed over to the purchasing group is not an end point.
- Out of scope: Calculating the current inventory (`P-05`), determining the supplier, approving and sending orders, receiving inspection, shelf replenishment, cancelling existing replenishment requests (except when a return in `T-02` is answered with a cancellation), and the screens and storage methods for recording and referring to replenishment requests (covered by the functional design). `cdfd-uc-replenishment` is the authoritative source for the order across groups, and `cdfd-purchasing` for the flow inside the purchasing group.

## 2. Triggers

The following table shows the occurrences that start this flow and the conditions under which it may start.

| Trigger ID | Occurrence                                                                                      | Source                                                               | Information received                                                         | Start condition                                             | Handling when it does not hold |
| ---------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------ |
| `T-01`     | Inventory fell below the replenishment criteria (`bes-stock-below-threshold`)                   | The sales management system that keeps the inventory record (`P-05`) | Product, sellable quantity, replenishment criteria, time when it fell below  | The target product and sellable quantity have been received | Do not start                   |
| `T-02`     | The purchasing group returned a replenishment request as not yet determined (`cdfd-purchasing`) | Purchase planning (`P-01`)                                           | Product, returned replenishment request, quantity that needs reconsideration | The returned replenishment request can be identified        | Do not start                   |

A replenishment request returned by `T-02` is assessed from `S-01` as an open request. Because the replenishment request stalls without an answer, the shop representative always does one of the following.

- When replenishment is needed and the quantity is reflected: revise the quantity in `E-03`, and hand the request over again to the purchasing group.
- When replenishment is not needed, or the quantity is not reflected: return a cancellation to the purchasing group.

## 3. Premises

- The shop representative can decide whether replenishment is needed and the request quantity (even when the family user representative finds that inventory fell below the criteria, the shop representative does the finalizing). While the shop representative cannot decide, do not start the flow, and hold the trigger.

## 4. Inputs

The following table shows, for each input used in the decision, where it is obtained, its purpose of use, and its authoritative source.

| Input                           | Where it is obtained  | Purpose of use                                                             | Required | Authoritative source  |
| ------------------------------- | --------------------- | -------------------------------------------------------------------------- | -------- | --------------------- |
| Target product                  | Product ledger        | Sales status, continued handling, replenishment criteria, order unit       | Yes      | Product ledger        |
| Sellable quantity               | Inventory record      | Difference from the replenishment criteria, and quantity needed            | Yes      | Inventory record      |
| Open requests                   | Replenishment request | Checking duplicates, and deciding whether the quantity can be changed      | Yes      | Replenishment request |
| Replenishment decision criteria | `br-reorder-point`    | Decision rules for whether replenishment is needed and the quantity needed | Yes      | `br-reorder-point`    |

An open request is a replenishment request for which the purchasing group has not recorded the receipt of goods. Among them, the quantity can be changed only for those for which the purchasing group has not yet determined the order content (`P-01-01`).

## 5. Processing

The following table shows the owner, decision, and completion condition of each step in the normal order, and the exceptions that apply.

| Step ID | CDFD process | Owner               | Input                                               | Activity / decision                                                                                                                  | Output / completion condition                                                                                                    | Exception      |
| ------- | ------------ | ------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `S-01`  | `P-06`       | Shop representative | Target product, sellable quantity                   | Decide from the sales status and continued handling whether the product is subject to the replenishment decision                     | That the product is subject to it, or that replenishment is not needed, is decided with a reason                                 | `E-01`         |
| `S-02`  | `P-06`       | Shop representative | Target product, sellable quantity, open requests    | Decide with `br-reorder-point` whether replenishment is needed as of the decision and the request quantity, and check for duplicates | Whether replenishment is needed, the request quantity, the BR ID that is the basis, and whether there is a duplicate are decided | `E-02`, `E-03` |
| `S-03`  | `P-06`       | Shop representative | Result of the decision that replenishment is needed | Approve a new or corrected replenishment request, with the basis for the decision attached                                           | There is an approved replenishment request with the product, quantity, basis, approver, and approval time                        | `E-04`         |
| `S-04`  | `P-06`       | Shop representative | Approved replenishment request                      | Hand it over to the purchasing group                                                                                                 | It has been confirmed that the purchasing group can refer to the replenishment request, and there is a handover time             | `E-05`         |

The request quantity in `S-02` is the quantity needed, as decided by `br-reorder-point`, adjusted to match the order unit (the minimum order quantity set by the supplier).

The shop representative applies the following branches in order from the top.

- When it is decided in `S-01` that sales have been suspended or discontinued, and when the sellable quantity as of the decision in `S-02` is at or above the criteria, finalize a record that replenishment is not needed, and end. Even if there is an open request, do not cancel it; keep in the record whether there is an existing request. For a request returned by `T-02`, however, return a cancellation reply to the purchasing group instead of making the record that replenishment is not needed, and end.
- When replenishment is needed in `S-02` and there is an open request, proceed to `E-03`. When replenishment is needed and there is no open request, proceed to `S-03`.

## 6. Outputs

The following table shows the four outputs that are finalized when the flow ends, and their recipients and conditions for finalization.

| Output                                                      | Recipient           | Condition for finalization                                                                                                                                | Authoritative source  | Subsequent processing                                                                   |
| ----------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| Replenishment request                                       | Purchasing group    | It was approved in `S-03` and meets the completion condition of `S-04`                                                                                    | Replenishment request | To `P-01-01` Determine order content                                                    |
| Record that replenishment is not needed                     | Shop representative | It has the target product, reason, time of the check, and whether there is an existing request, and no new request is created                             | Inventory record      | Reassess after the next sale or receipt of goods                                        |
| Record that no new request is needed because of a duplicate | Shop representative | It has the target product, existing request, reason, and time of the check, and no new request is created                                                 | Replenishment request | Continue processing the existing request                                                |
| Cancellation reply                                          | Purchasing group    | It has the replenishment request returned by `T-02`, the reason for the cancellation, and the time of the check, and the purchasing group can refer to it | Replenishment request | The purchasing group does not determine the order content of that replenishment request |

For a replenishment request, the same condition for finalization applies to both a new request and a corrected request in which the quantity was reflected in `E-03`.

## 7. Exceptions and alternative paths

The following table shows, for each exception that changes the business outcome or subsequent processing, the range to stop and the condition to resume.

| Exception ID | Target step | Detection condition                                                                              | Stopping range                | Owner               | Handling                                                                                                                                                                                                                                                               | Condition to resume / alternative outcome                                                                                                                                                                                                                                                                                                    |
| ------------ | ----------- | ------------------------------------------------------------------------------------------------ | ----------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E-01`       | `S-01`      | A required item in “Inputs” is unknown                                                           | `S-01` and later              | Shop representative | Keep the missing item, the target product, and whom to ask for confirmation in the hold record                                                                                                                                                                         | After it is filled in, resume from `S-01`, and finalize one of the replenishment request, the record that replenishment is not needed, the record that no new request is needed because of a duplicate, and the cancellation reply according to the decision                                                                                 |
| `E-02`       | `S-02`      | The open requests cannot be obtained                                                             | `S-02` and later              | Shop representative | Suspend, and keep the failure to obtain them in the hold record                                                                                                                                                                                                        | After they are obtained, resume from `S-02`, and finalize one of the replenishment request, the record that replenishment is not needed, the record that no new request is needed because of a duplicate, and the cancellation reply according to the decision                                                                               |
| `E-03`       | `S-02`      | Replenishment is needed, and there is an open request for the same product                       | Finalization of a new request | Shop representative | If the existing request is before the determination in `P-01-01`, decide whether to reflect this request quantity in the existing request. If it is after the determination, do not reflect it, and make a record that no new request is needed because of a duplicate | When reflecting it, approve again from `S-03` with the quantity after the reflection, and hand it over again in `S-04`. When not reflecting it, end with a record that no new request is needed because of a duplicate. When not reflecting it for a request returned by `T-02`, return a cancellation reply instead of that record, and end |
| `E-04`       | `S-03`      | The basis for the decision cannot be recorded                                                    | Approval and later            | Shop representative | Do not approve the replenishment request, and keep the situation in the hold record                                                                                                                                                                                    | After the basis is confirmed, resume from `S-03`                                                                                                                                                                                                                                                                                             |
| `E-05`       | `S-04`      | It cannot be confirmed that the purchasing group can refer to the approved replenishment request | Handover                      | Shop representative | Keep it approved and not handed over, and keep the situation in the hold record                                                                                                                                                                                        | After it is confirmed that the purchasing group can refer to the replenishment request, resume from `S-04`                                                                                                                                                                                                                                   |

## 8. Verification and acceptance viewpoints

Apply the input conditions in the following table, and accept if the expected business outcomes and records are all in place.

| Viewpoint                                    | Input condition                                                                                                                       | Expected business outcome                                                                                                                                             | Verifiable record                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Replenishment is needed                      | Currently being sold, below the criteria, no open request                                                                             | One approved replenishment request is handed over in a state in which the purchasing group can refer to it                                                            | Replenishment request                                       |
| Replenishment is not needed                  | `T-01`, with sales suspended or discontinued, or at or above the criteria at the decision                                             | There is no new request, and the reason why replenishment is not needed and whether there is an existing request remain                                               | Record that replenishment is not needed                     |
| Reflecting a duplicate in the quantity       | Replenishment is needed, the open request is before the determination in `P-01-01`, and the shop representative chooses to reflect it | There is no new request, and the corrected replenishment request is approved again and handed over again to the purchasing group                                      | Replenishment request                                       |
| Request returned from purchasing             | `T-02`, replenishment is needed, and the shop representative chooses to reflect it                                                    | There is no new request, and the returned replenishment request is approved again and handed over again to the purchasing group                                       | Replenishment request                                       |
| Cancelling a returned request                | `T-02`, with replenishment not needed, or the shop representative does not reflect it                                                 | There is no new request, and the purchasing group can refer to a cancellation reply with the reason                                                                   | Cancellation reply                                          |
| No new request because of a duplicate        | `T-01`, replenishment is needed, and the open request is after the determination in `P-01-01`, or it is not reflected                 | There is no new request, and the existing request and the reason remain                                                                                               | Record that no new request is needed because of a duplicate |
| Resuming after a missing input               | Detection condition of `E-01` or `E-02`                                                                                               | The hold record remains, and one of the four outputs is finalized according to the decision after the input is filled in                                              | Hold record, record of each output                          |
| Resuming after a missing basis               | Detection condition of `E-04`                                                                                                         | It is not approved until the basis is confirmed, and the replenishment request is finalized after the confirmation                                                    | Hold record, replenishment request                          |
| Resuming after the handover was not possible | Detection condition of `E-05`                                                                                                         | The flow does not end until it is confirmed that the request can be referred to, and a replenishment request with a handover time is finalized after the confirmation | Hold record, replenishment request                          |

## 9. Unresolved matters

The following table shows the open questions that have not been decided and their handling until they are decided.

| Open question                                                                                                                                      | Affected sections and steps | Interim handling                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: In which flow to cancel an open request (except one returned by `T-02`) for a product whose sales have been suspended or discontinued | “Overview”, `S-01`          | This document does not cancel it, and keeps in the record that replenishment is not needed whether there is an existing request. After the decision, revisit what is out of scope |
