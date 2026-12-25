---
specdojo:
  id: specdojo:stsd-sample
  type: data
  status: draft
  rulebook: specdojo:stsd-rulebook
  based_on: []
  translated_from:
    locale: ja
    source_hash: 05345505c32c839c2170debf9bd8ebcfc27fa5a796d7b3f565f660e3fa8996aa
    date: "2026-12-25"
---

# Product Status Definition

This document defines the statuses and transitions of the products of Kinuya Candy Shop, from delivery to sale, return, or disposal.

## 1. Purpose

The status manages the progress of a product from acceptance to sale, return, or disposal, and whether it can be sold. The shopkeeper on duty (the shop representative or the family user representative) uses the status to decide which of the following can be done next: inspection, shelf replenishment, handover to the customer, return to the supplier, or disposal.

## 2. Scope of application

- Target: One unit (individual item) of a product that the shop ordered from a supplier and received
- Range of business: Acceptance of received goods, starting from the receipt of the product, inspection, shelf replenishment, sales, returns to the supplier, and disposal of sellable products. The ordering business before delivery, what is done after handover to the customer, and the part of a short delivery whose physical items did not arrive are out of scope
- End state: The life cycle under the management of the shop ends with the finalization of the sales processing, the return processing, or the disposal processing

## 3. Determining the status

- Authoritative source of the status: Purchase record, inventory record, and sales record. In the records, individual items in the same status within the same delivery line item are grouped by quantity. The placement of the physical items is checked as a supplement on the display shelf or in the return storage box
- Unique determination:
  - Determine the status for each individual item, and do not classify one individual item into multiple statuses at the same time. Do not assign a status before the acceptance of received goods, and do not judge an item as received only from the record of the acceptance date and time and the quantity
  - Compare the records of the target individual item in the order in which the business activities occurred. From the start, follow in order the transitions whose conditions in the transition tables are all satisfied. The destination of the last transition that held is the current status. A transition that satisfies only part of its condition does not hold, and the status of its source is kept
  - When only some of the individual items have advanced in inspection, sales, or disposal, give only the quantity that advanced the status of the destination, and keep the remaining quantity in the status of the source
- Handling of compatibility: No reinterpretation of old status values or old events is needed. When a record is missing and the status cannot be determined, do not fill it in from the physical items alone; determine the status again after the shop representative checks and completes the record

## 4. Status list

The following table maps the value and name of each status to its meaning, the condition that must hold, and where it is managed.

| Value            | Status name    | Common name            | Meaning                                                                                                                                                                                                                                                                                                                 | Condition that must hold                                                                                                                                                                                       | Where it is managed                 |
| ---------------- | -------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `received`       | Received       | Items that came in     | A product that the shop has received and whose inspection result is not yet determined                                                                                                                                                                                                                                  | The delivery information was compared with the order content, the acceptance date and time and the quantity were recorded in the purchase record, and the inspection result has not been recorded yet          | Purchase record, inspection area    |
| `inspected`      | Inspected      | Items checked          | A product whose inspection result has been recorded and that is in the middle of being placed or separated according to the result                                                                                                                                                                                      | The inspection result and the reason were recorded in the purchase record, and neither the inventory update and placement on the sales floor nor the separation into the return storage box is completed       | Purchase record, inspection area    |
| `sellable`       | Sellable       | Items that can be sold | A product that passed the inspection and can be sold in the shop                                                                                                                                                                                                                                                        | The pass in the inspection was recorded, the inventory quantity was updated and the accepted goods were placed on the display shelf, and neither the completion of a sale nor a disposal has been recorded yet | Inventory record, display shelf     |
| `sold`           | Sold           | Items that were sold   | A product for which the checkout is finished and that was handed over from the shop inventory to the customer                                                                                                                                                                                                           | The sales record was finalized, inventory was reduced, and the customer received the product                                                                                                                   | Sales record                        |
| `return-pending` | Return pending | Items to return        | An excess delivery beyond the order quantity, or a product that cannot be accepted because of poor quality. Poor quality is one of the following: the product is broken or crushed, its individual packaging is torn or opened, or the best-before date or use-by date shown on it has passed as of the inspection date | The reason for the failure was recorded in the purchase record and the product was separated into the return storage box, and the return date and quantity have not been recorded yet                          | Purchase record, return storage box |
| `returned`       | Returned       | Items sent back        | A product that was returned to the supplier and is no longer managed by the shop                                                                                                                                                                                                                                        | The product was handed over to the supplier, and the return date and quantity were recorded in the purchase record                                                                                             | Purchase record                     |
| `disposed`       | Disposed       | Items thrown away      | A product that can no longer be sold and that was removed from the shop inventory by registering its disposal                                                                                                                                                                                                           | The disposal was registered in the inventory record, and the inventory quantity was reduced                                                                                                                    | Inventory record                    |

## 5. Status transitions

The diagram is split into the normal path and the exception path, so that the flow up to a sale and the flows of returns and disposal can be checked separately.

The diagram of the normal path (`T-01` to `T-05`) and the table directly below it show the transition conditions and notes from the acceptance of received goods to the finalization of the sales processing. The statuses shared with the exception path are Inspected (`inspected`) and Sellable (`sellable`).

```mermaid
stateDiagram-v2
  state "Received<br>received" as received
  state "Inspected<br>inspected" as inspected
  state "Sellable<br>sellable" as sellable
  state "Sold<br>sold" as sold
  [*] --> received : T-01 Acceptance of received goods / After receipt of the product, the delivery information was compared with the order content, and the acceptance date and time and the quantity were recorded in the purchase record
  received --> inspected : T-02 Recording of the inspection result / The inspection result and the reason were recorded in the purchase record
  inspected --> sellable : T-03 Completion of the inspection / The result is a pass, inventory was updated, and the product was placed on the sales floor
  sellable --> sold : T-04 Handover of the product / The checkout, the sales record, the reduction of inventory, and the receipt by the customer are completed
  sold --> [*] : T-05 Finalization of the sales processing / The sales record and the inventory record match
```

| Transition ID | Source    | Destination | Event                                | Condition                                                                                                                                                                          | Notes                                                                                                                                                                                                                                                                                                                              |
| ------------- | --------- | ----------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `T-01`        | Start     | Received    | Acceptance of received goods         | After receipt of the product, the delivery information was compared with the order content, and the acceptance date and time and the quantity were recorded in the purchase record | If the comparison has not been done, the shopkeeper on duty checks the delivery information against the order content before finalizing the acceptance                                                                                                                                                                             |
| `T-02`        | Received  | Inspected   | Recording of the inspection result   | The inspection result and the reason were recorded in the purchase record                                                                                                          | If the physical items have only been looked at and the result has not been recorded, the item stays Received, and the shopkeeper on duty who inspected it records the result                                                                                                                                                       |
| `T-03`        | Inspected | Sellable    | Completion of the inspection         | The result is a pass, inventory was updated, and the product was placed on the sales floor                                                                                         | An individual item that is neither part of an excess delivery nor of the poor quality defined in the status list is a pass. The shopkeeper on duty checks the inventory record and the display shelf, and takes the item over as one to be sold. Even if the item passed, its sale is on hold while the placement is not completed |
| `T-04`        | Sellable  | Sold        | Handover of the product              | The checkout, the sales record, the reduction of inventory, and the receipt by the customer are completed                                                                          | The shopkeeper on duty checks up to the receipt by the customer. If only the checkout is completed, the item is not Sold. In this case, if the family user representative is minding the shop, the family user representative hands off the handover and records that are not completed to the shop representative                 |
| `T-05`        | Sold      | End         | Finalization of the sales processing | The sales record and the inventory record match                                                                                                                                    | If they do not match, the shop representative compares the target product and quantity, corrects the records, and then finalizes the processing. The sale is not redone for the comparison                                                                                                                                         |

The diagram of the exception path (`T-06` to `T-10`) and the table directly below it show the conditions and notes of the transitions for returns after the inspection and for the disposal of sellable products. The statuses shared with the normal path are Inspected (`inspected`) and Sellable (`sellable`).

```mermaid
stateDiagram-v2
  state "Inspected<br>inspected" as inspected
  state "Return pending<br>return-pending" as return_pending
  state "Returned<br>returned" as returned
  state "Sellable<br>sellable" as sellable
  state "Disposed<br>disposed" as disposed
  inspected --> return_pending : T-06 Completion of the inspection / The result is an excess delivery or poor quality, and the applicable individual items were separated into the return storage box
  return_pending --> returned : T-07 Completion of the return processing / The product was handed over to the supplier, and the return date and quantity were recorded in the purchase record
  returned --> [*] : T-08 Finalization of the return processing / The returned products and the purchase record match
  sellable --> disposed : T-09 Registration of the disposal / The disposal was registered in the inventory record, and the inventory quantity was reduced
  disposed --> [*] : T-10 Finalization of the disposal processing / The disposed products and the inventory record match
```

| Transition ID | Source         | Destination    | Event                                   | Condition                                                                                                                        | Notes                                                                                                                                                                                                                                                                                                                                                                       |
| ------------- | -------------- | -------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `T-06`        | Inspected      | Return pending | Completion of the inspection            | The result is an excess delivery or poor quality, and the applicable individual items were separated into the return storage box | The shopkeeper on duty checks the reason for the failure and the separation into the return storage box. If the separation is not completed, the item is not mixed with the items to be sold. In this case, if the family user representative is minding the shop, the family user representative hands off the separation that is not completed to the shop representative |
| `T-07`        | Return pending | Returned       | Completion of the return processing     | The product was handed over to the supplier, and the return date and quantity were recorded in the purchase record               | If there is only a handover without a record, the item stays Return pending, and the shopkeeper on duty who returned it completes the record. The product is not sent again                                                                                                                                                                                                 |
| `T-08`        | Returned       | End            | Finalization of the return processing   | The returned products and the purchase record match                                                                              | The shop representative compares the products and quantities handed over to the supplier with the record. If they do not match, the item stays Returned, and the processing is finalized after the record is completed or corrected                                                                                                                                         |
| `T-09`        | Sellable       | Disposed       | Registration of the disposal            | The disposal was registered in the inventory record, and the inventory quantity was reduced                                      | If the product has only been removed from the display shelf and the disposal has not been registered, the item stays Sellable, and the shopkeeper on duty registers the disposal                                                                                                                                                                                            |
| `T-10`        | Disposed       | End            | Finalization of the disposal processing | The disposed products and the inventory record match                                                                             | The shop representative compares the disposed products and quantities with the record. If they do not match, the item stays Disposed, and the processing is finalized after the record is completed or corrected                                                                                                                                                            |
