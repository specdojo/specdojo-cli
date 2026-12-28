---
specdojo:
  id: specdojo:bes-index-sample
  type: requirement
  status: draft
  rulebook: specdojo:bes-index-rulebook
  based_on:
    - specdojo:cdfd-overview-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 129385ba4827a0f555553d7d2745a5fc3e235cd46b235387463ddba5d2cddc31
    date: "2026-12-28"
---

# Business Event List: Kinuya Candy Shop Sales Management

This document defines, as a list, the business occurrences that start each process area in the shop operations of Kinuya Candy Shop. It covers the starting events of the 10 areas of purchasing, sales, inventory, customer, and closing listed in “Process areas” of the [[specdojo:cdfd-overview-sample|Conceptual Data Flow Diagram (Overview)]]. That document is the authoritative source for the area IDs, the area names, and the wording of the starting events. Discounts, cancellations, and returns are not included in the list because they are occurrences inside an area (they are not outside the scope of the business). To add a starting event, revise the higher-level CDFD first. “Shopkeeper on duty” refers to the shop representative and the family user representative when they are minding the shop.

This list aligns the points at which sales, receipt of goods, and credit are recorded. It distinguishes a request to purchase from the finalization of the checkout, and a delivery from the receiving record after inspection, to prevent missed entries and double counting. Business process specifications (BPS), UI, and test specifications use the rows of this list as the units of occurrence. The steps after an event is received are left to BPS, the calculation of amounts to business rules (BR), the statuses of transactions to the status definition, and the values, syntax, and structure of factual data to the data model and schemas.

## 1. Business event list

<!-- prettier-ignore -->
| Event ID | Event name | Starting area | What happened | When it happened | Who / what | Conditions for occurrence | Factual data |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bes-restock-requested` | A replenishment request was received from inventory | `P-01` | What to replenish and the quantity, decided in the replenishment decision, were passed to purchase planning. | When purchase planning received the replenishment request. It is not the time of the order. | Shop representative | The product to replenish and the quantity are identified. | Product, replenishment quantity, time of request |
| `bes-goods-delivered` | Goods were delivered by the supplier | `P-02` | The ordered goods arrived at the shop. | When the shopkeeper on duty received the delivery. It is not the time when the inspection was completed. | The supplier delivers, and the shopkeeper on duty receives | There is a corresponding order (for a delivery without an order, see “Unresolved matters”). | Supplier, product, delivered quantity, time of receipt, received by |
| `bes-cash-sale-confirmed` | A customer purchased products | `P-03` | A customer purchased products with cash in the shop. | When the sales management system recorded the checkout finalization. It does not wait for the printing of the shop copy. | The shopkeeper on duty checks the receipt of cash, and the sales management system records the finalization | It is a cash transaction whose line items and amount due have been checked, the amount received is equal to or greater than the amount due, and the checkout is not finalized. For a sale on credit, see `bes-credit-sale-requested`. | Transaction number, product line items, amount due, amount received, amount of change, payment category, checkout finalization time, finalized by |
| `bes-credit-sale-requested` | A regular customer asked to buy on credit | `P-04` | A registered regular customer asked to make a purchase and pay for it later. | Within the limit, when the shopkeeper on duty received the request (for a request over the limit, see “Unresolved matters”). | Regular customer | The person who made the request is registered in the customer ledger. | Customer, product, quantity, amount due, time of request, accepted by |
| `bes-sale-recorded` | A sale was recorded | `P-05` | A record of a sale that reduces inventory was established. The received quantity is not included, because receiving inspection (`P-02`) reflects it in the inventory record. | When the finalization of the sale was recorded. | The sales management system that received the record of the sale | It is either the checkout finalization of a cash sale or the record of a credit sale. | Product, quantity sold, time of recording, original transaction |
| `bes-stock-below-threshold` | Inventory fell below the replenishment criteria | `P-06` | The sellable quantity of a product (the inventory quantity minus the reserved units) became less than the replenishment criteria (reorder point) in the product ledger. | When the inventory record fell below the criteria. It is not the time when someone looked at the shelf. | The sales management system that keeps the inventory record | Replenishment criteria are defined for the target product. | Product, sellable quantity, replenishment criteria, time when it fell below |
| `bes-credit-use-requested` | A regular customer asked to use credit | `P-07` | A regular customer not registered in the customer ledger asked to use credit. | When the shop representative received the request. It is not the time when the registration was completed. | Regular customer | The person who made the request is not registered in the customer ledger. | Contact information of the person who made the request, desired credit limit, time of request |
| `bes-credit-payment-offered` | A regular customer offered to pay the credit | `P-08` | A regular customer offered to pay all or part of the outstanding credit balance. | When the shop representative received the offer. It is not the time when the balance was updated. | Regular customer | The customer who made the offer has an outstanding credit balance. | Customer, payment amount, time of offer, accepted by |
| `bes-store-closed` | The shop closed for the day | `P-09` | Business for the day ended. | When the shop representative declared the shop closed. It does not occur while the shop is still open, even past closing time. | Shop representative | The shop is open for business on that day. | Business day, time of closing |
| `bes-month-end-closed` | The closing at the end of the month was finalized | `P-10` | The closing of the target month was finalized. | When the shop representative finalized the closing of the target month. It does not occur merely because the end of the calendar month arrives. | Shop representative | The target month is identified (for the relationship with the daily closing, see “Unresolved matters”). | Target month, time when the closing was finalized |

## 2. Detailing in individual specifications

The following table maps the business events in the list that are detailed to the individual specifications that define the details.

| Event ID                    | Individual specification                                                                   | Range to be detailed                                     | Reason for detailing                                                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bes-cash-sale-confirmed`   | [[specdojo:bes-sample\|Business Event: Finalization of an Over-the-Counter Cash Checkout]] | The whole of the row                                     | To detail the boundary between finalization and adding line items, checking amounts, redisplaying, and printing, as well as the number of occurrences in one transaction and the correspondence with the line items |
| `bes-credit-sale-requested` | `bes-credit-sale-over-limit` (not created)                                                 | When a request that exceeds the credit limit is received | When the limit is exceeded, interpretations are divided on whether it is established by acceptance of the request or by approval of the shop representative                                                         |

## 3. Unresolved matters and conditions for approval

### 3.1. Unresolved matters

<!-- prettier-ignore -->
| Open question | Impact and interim handling |
| --- | --- |
| _UNDECIDED_: Whether to include deliveries without an order in `bes-goods-delivered` | Under the current definition, `bes-goods-delivered` does not occur for a delivery without an order. Until this is decided, do not finalize the BPS, UI, and tests for deliveries without an order. Once it is decided, correct the conditions for occurrence of `bes-goods-delivered`, or compare with the higher-level CDFD and add a row |
| _UNDECIDED_: Whether a request over the credit limit is established by acceptance or by approval of the shop representative | Within the limit, use the definition in the list. Do not use the over-limit path as finalized input until it is decided in the individual specification (“Detailing in individual specifications”). Once it is decided, correct the row of `bes-credit-sale-requested`, and the expected results in the BPS, business rules (BR), UI, and tests for credit sales |
| _ASSUMPTION_: The closing of the shop is taken to be when the shop representative declares it. The relationship between the closing at the end of the month and the daily closing of the last business day has not been confirmed | The points at which the daily and monthly processes start may change. Once the relationship is decided using examples of a day with extended hours and a month whose last day is a shop holiday, correct the higher-level CDFD and the rows of `bes-store-closed` and `bes-month-end-closed` |
| _ASSUMPTION_: The factual data column lists, by conceptual names, the information observable at the point of occurrence from among the records in “Data stores” of the higher-level CDFD. It has not been compared with the data models of the sales record, inventory record, and credit ledger | Until it is compared, do not use the factual data column as finalized input. If the comparison finds a row whose information is not all available at the point of occurrence, or a row that includes a result after the occurrence, correct the factual data of that row |
| _UNDECIDED_: Whether to resolve the difference between the wording of the starting event of `P-03` (“A customer brought goods from the sales floor and asked to check out”) and the event name (checkout finalization) in the higher-level CDFD or in the row | Do not use the row of `bes-cash-sale-confirmed` as finalized input until this is decided. Once it is decided, correct the starting event in the higher-level CDFD or the event name of the applicable row |

### 3.2. Comparison results and conditions for treating the list as finalized input

Before the list was made finalized input to BPS, UI, and tests, the comparisons in the following table were carried out. Except for the ranges excluded in “Handling as finalized input” of each row and the ranges in “Unresolved matters”, treat the rest as finalized input.

<!-- prettier-ignore -->
| What was checked | Result | Handling as finalized input |
| --- | --- | --- |
| Correspondence between the 10 areas and starting events of the higher-level CDFD and the valid rows | 10 valid rows correspond one to one to the 10 areas, and there are 0 rows without a source and 0 omissions. For `P-03`, the wording of the starting event and the event name differ | For the one difference in wording, as stated in “Unresolved matters”, do not use the applicable row as finalized input until it is decided which to correct |
| Blanks in required columns | 0 blanks in the 8 columns of all 10 rows | Use as finalized input |
| Format and duplication of event IDs | All 10 conform to the format `bes-<event>`, with 0 duplicates (no retired rows) | Use as finalized input |
| Judging occurrence and non-occurrence from each row | It can be judged that there is no finalization while the cash received is insufficient or line items are being checked, and that there is no additional finalization when a finalized transaction is redisplayed or reprinted. Receipt of a delivery can also be distinguished from the receiving record after inspection, and the declaration of closing from the arrival of closing time | Use as finalized input. Individual decision examples are left to the individual business event specifications (BES) |
| Detailing correspondence and references from the individual BES | `bes-cash-sale-confirmed` matches: the individual BES refers to the list and to the event ID of the corresponding row. `bes-credit-sale-over-limit` has not been checked because it has not been created | Exclude the range over the credit limit until the individual BES is created |
| Comparison of the factual data with the data model | Not carried out | As stated in “Unresolved matters”, do not use the factual data column as finalized input until it is compared |
