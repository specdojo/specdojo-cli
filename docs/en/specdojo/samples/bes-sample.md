---
specdojo:
  id: specdojo:bes-sample
  type: requirement
  status: draft
  rulebook: specdojo:bes-rulebook
  based_on:
    - specdojo:bes-index-sample
    - specdojo:bdd-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 3fb1bee6270c1621224c8eee2fdcf57b7f10c215fef5f1e1720a451334ae1d5a
    date: "2026-12-28"
---

# Business Event: Finalization of an Over-the-Counter Cash Checkout

To avoid confusing transactions still being entered and confirmation of amounts with actual sales at Kinuya Candy Shop, define the fact that the cash checkout of one transaction was finalized. The criteria for being able to use this document are that the presence or absence of an occurrence and the number of occurrences can be decided from the situations in “Conditions for occurrence”, and that the line items and amounts of the same transaction can be mapped to each other from “Factual data”.

_ASSUMPTION_: This covers over-the-counter cash sales on one tablet in a single shop. Credit sales, returns, cancellations, and the daily closing are separate events.

This document details `bes-cash-sale-confirmed` (“A customer purchased products”, starting area `P-03`) in the [[specdojo:bes-index-sample|Business Event List]], and defines the point at which the purchase is established as the finalization of the cash checkout.

## 1. What happened

For one transaction, the shopkeeper on duty checked the purchase line items, the amount due, and the receipt of cash, and finalized the checkout.

- It occurs once per finalization of one transaction. It does not occur for each line item.
- It does not occur merely by adding a product, correcting a quantity, or displaying the total amount.
- Printing the shop copy and updating inventory are business activities after the checkout finalization.

## 2. When it happened

The point of occurrence is when the sales management system recorded the checkout finalization of the target transaction. Do not replace it with the time when the customer handed over the cash, the time when the screen was viewed or the shop copy was reprinted, or the time when the daily closing was finalized.

## 3. Who / what

The following shows, for each starting point of shopkeeping, the party that requests the finalization and the party that records it.

| Starting point category                | Party that requests the finalization | Party that records the finalization | Responsibility of each party                                                                              |
| -------------------------------------- | ------------------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Shopkeeping by the shop representative | Shop representative                  | Sales management system             | Checks the line items, the amount due, the receipt of cash, and the change, and requests the finalization |
| Shopkeeping by a family member         | Family user representative           | Sales management system             | Performs the same checks as the shop representative, and requests the finalization                        |

- In this document, the shop representative and the family user representative are called the “shopkeeper on duty”. The boundary of occurrence is the same no matter who minds the shop.
- The customer is the party that hands over the cash, not a party that requests the system to finalize the checkout.

## 4. Conditions for occurrence

It occurs when all of the following conditions hold.

1. It is an over-the-counter cash transaction, and the sales management system has no record yet that its checkout was finalized (the placeholder ID of the status definition is `stsd-order-status`).
2. There is at least one product line item, and the shopkeeper on duty has checked the purchase content and the amount due.
3. The amount received is equal to or greater than the amount due, and the shopkeeper on duty has checked the receipt and the change.
4. The sales management system recorded the checkout finalization in response to the finalization request by the shopkeeper on duty.

The calculation of amounts and the handling of fractions are left to the business rule for calculating the sales amount (placeholder ID `br-sales-amount`; not created and not compared). The shop copy and inventory update after the finalization, and the reconciliation of facts and recovery, are left to the sales process (placeholder ID `bps-sales-order-flow`).

The following shows, for each situation that tends to be at the boundary, the presence or absence of an occurrence, the number of occurrences, and the basis for the judgment.

| Situation                                                                   | Presence or absence and number of occurrences                                                | Basis for the judgment                                                                                                                |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Finalizing multiple product line items as one transaction                   | Once                                                                                         | The unit is the finalization of the transaction                                                                                       |
| The amount received is less than the amount due                             | Does not occur                                                                               | Condition 3 is not met                                                                                                                |
| The input is being rechecked after cash is received and before finalization | Does not occur                                                                               | There is no record of finalization                                                                                                    |
| Stopped without knowing whether finalization had been recorded              | Not judged until reconciled. Once if finalization was recorded; does not occur if it was not | Do not infer the presence or absence of an occurrence from the receipt or the stop alone. Reconciliation is done in the sales process |
| Reprinting the shop copy of a finalized transaction                         | Does not occur anew                                                                          | It is a reference to the same transaction                                                                                             |
| Printing of the shop copy fails after finalization                          | Remains the one occurrence at finalization                                                   | Printing is processing after the finalization                                                                                         |
| Accepting a purchase on credit                                              | Does not occur                                                                               | It is outside the range of cash transactions                                                                                          |

## 5. Factual data

The following shows the items held as the facts of the checkout finalization and their business meaning. Types, formats, and structures are left to the sales transaction record and sales line item in the [[specdojo:bdd-sample|Business Data Dictionary (Candy Shop Sales Management)]].

| Item                       | Business meaning                                                                                    | Condition under which it is needed                      |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Transaction number         | Identifies the one sales transaction that was finalized                                             | Always needed                                           |
| Checkout finalization time | The point at which the event occurred, as defined in “When it happened”                             | Always needed                                           |
| Finalized by               | The actual shopkeeper on duty who requested the finalization                                        | Always needed                                           |
| Product line items         | The products, the quantities, and the breakdown of the sales amount as of the checkout finalization | Always needed                                           |
| Amount due                 | The amount billed to the customer                                                                   | Always needed                                           |
| Amount received            | The amount of cash whose receipt the shopkeeper on duty confirmed                                   | Always needed                                           |
| Change                     | The amount of change confirmed in the checkout                                                      | Always needed. The absence of change is also identified |
| Payment category           | Information showing that it is a cash checkout                                                      | Always needed                                           |

The transaction number, checkout finalization time, amount due, payment category, and product line items correspond to the sale ID, sale date and time, total amount, payment method, and sales line items in the same dictionary.

_UNDECIDED_: The same dictionary has no items corresponding to the amount received, change, and finalized by, and the status definition `stsd-order-status` has not been created, so the status that corresponds to the fact in condition 1 cannot be compared. For the time being, judge by the conditions in this document and the table of situations; once the dictionary and the status definition are settled, revisit condition 1 of “Conditions for occurrence” and the items in this section.

### 5.1. Confirmation examples of the correspondence with transactions

Map the checkout finalization to the line items and amounts by transaction number. Bulk and parallel requests are not covered, so the factual data has no identifier that groups requests. The mapping is regarded as correct if all the facts to confirm hold in each situation in the following table.

| What is checked                                     | Fact to confirm                                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Transaction `TX-A` has two product line items       | One finalization includes both line items, and both can be traced to the amount due of `TX-A`      |
| Another transaction `TX-B` is finalized right after | The line items, amounts received, and change are not mixed, and there is one finalization for each |
| The shop copy of `TX-A` is reprinted                | It refers to the same transaction number, and is not counted as a new checkout finalization        |
