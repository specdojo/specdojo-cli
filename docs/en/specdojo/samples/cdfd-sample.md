---
specdojo:
  id: specdojo:cdfd-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-rulebook
  based_on:
    - specdojo:cdfd-overview-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 198a5acce3e46acb9b321bbfaaebec14d7d1b215a90506294c5ff079bf7fb501
    date: "2026-12-25"
---

# Conceptual Data Flow Diagram (by Process Group): Purchasing

This document is the conceptual data flow diagram of the “Purchasing” group (`P-01` to `P-02` in the [[specdojo:cdfd-overview-sample|Conceptual Data Flow Diagram (Overview)]]) of sales management at Kinuya Candy Shop. When created as a product deliverable, its ID is `cdfd-purchasing`.

## 1. Purpose

This document is for agreeing on the internal flow of the purchasing group and its delegation boundaries with the inventory and sales groups, and for use as input to subsequent design. It lets readers determine the start conditions from the replenishment request through ordering, receiving inspection, and shelf replenishment and return handover, and the key exceptions in ordering and receiving.

## 2. Scope of application

- **Scope**: Of the current business (AS-IS) of a single shop, this document covers purchase planning (`P-01`) and receiving inspection (`P-02`). The range is from receiving a replenishment request from the inventory group, through ordering and receiving inspection, updating the purchase record and the inventory record, to putting the accepted goods on the display shelf and handing them over to the sales group. The parties involved are the shop representative, the family user representative, and the supplier; the system boundary extends to reading the product ledger and updating the purchase record and the inventory record.
- **Out of scope**: Calculating inventory quantities and deciding whether replenishment is needed are left to `cdfd-inventory`, over-the-counter sales to `cdfd-sales`, the cross-group order to `cdfd-uc-replenishment`, and status names and transitions to `stsd-purchase` and `stsd-product`. Screen operations, physical fields, and storage methods are not covered. See the [[specdojo:prj-overview-sample|Project Overview]] for the common principles of the division of responsibilities.

## 3. Process areas

The purchasing group inherits two areas defined in the CDFD overview: purchase planning (`P-01`) and receiving inspection (`P-02`). The CDFD overview is the authoritative source for area IDs, names, business purposes, main owners, and starting events; this section defines the processes inside the areas.

### 3.1. Purchase planning (P-01)

| Process ID | Process                 | Business purpose                                                                                                                                                    | Main owner          | Start condition                                               | Completion condition                                                                                         | Requirement level |
| ---------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------- |
| `P-01-01`  | Determine order content | Determine the quantities of the replenishment request to match the order units, assign a supplier, and produce order content that can be presented to the supplier. | Shop representative | A replenishment request was received from the inventory group | The supplier, products, quantities, and order units are determined as the order content to be approved.      | Required          |
| `P-01-02`  | Record and send order   | Record the approved order content and place the order with the supplier.                                                                                            | Shop representative | The shop representative approved the order content            | The approved order content is recorded in the purchase record, and its sending to the supplier is confirmed. | Required          |

### 3.2. Receiving inspection (P-02)

| Process ID | Process                  | Business purpose                                                                                                                                                  | Main owner                                                    | Start condition                                                       | Completion condition                                                                                                                                              | Requirement level                                                                                        |
| ---------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `P-02-01`  | Receive goods            | Match the delivery with the order content, record the fact of receipt, and accept the goods for inspection.                                                       | Family user representative (accountable: shop representative) | Goods were delivered by the supplier                                  | The delivered goods are matched with a unique order record, and the date and time of receipt and the quantities can be confirmed in the purchase record.          | Required                                                                                                 |
| `P-02-02`  | Inspect received goods   | Check the delivered quantities and quality, and judge which goods are accepted and which are to be returned.                                                      | Family user representative (accountable: shop representative) | The delivery was matched with the order content                       | All goods to be inspected are classified without omission as accepted goods or goods to be returned, and the reasons are confirmed.                               | Required                                                                                                 |
| `P-02-03`  | Finalize purchase record | Record the inspection result and the purchase content, and reflect the received quantities of the accepted goods in the inventory record.                         | Family user representative (accountable: shop representative) | The inspection was completed                                          | The purchase record, read back, matches the inspection result, and the received quantities of the accepted goods can be confirmed in the inventory record.        | Required                                                                                                 |
| `P-02-04`  | Replenish shelves        | Put the accepted goods on the display shelf, and make them, together with the finalized received quantities and acceptance results, available to the sales group. | Family user representative (accountable: shop representative) | There are accepted goods after the purchase record is finalized       | All accepted goods are placed on the display shelf, and the received quantities and acceptance results in the purchase record are handed over to the sales group. | Conditional (if there are no accepted goods, it is not started and the flow completes after the return)  |
| `P-02-05`  | Hand over returns        | Hand over the goods that cannot be accepted and the return information to the supplier.                                                                           | Shop representative                                           | There are goods to be returned after the purchase record is finalized | The goods to be returned are handed over to the supplier, and the return date and quantities can be confirmed in the purchase record.                             | Conditional (if there are no such goods, it is not started and the flow proceeds to shelf replenishment) |

## 4. Data stores

From “Data stores” in the CDFD overview, this section shows only the rows that the purchasing group reads or writes, with the same names and categories. Each row corresponds to the node of the same name in the conceptual data flow.

### 4.1. Master and configuration data

| Data store     | Read/write | Use in this group                                                      |
| -------------- | ---------- | ---------------------------------------------------------------------- |
| Product ledger | Read       | Used to assign suppliers and to write the order content in order units |

### 4.2. Transaction data

| Data store       | Read/write      | Use in this group                                                                                                                                                                                                               |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purchase record  | Read and update | Used to record the order content, to match goods when received, to read the received quantities and acceptance results passed to sales and the inspection results of goods to be returned, and to record the return information |
| Inventory record | Update          | Reflects the received quantities of the accepted goods and determines the inventory before shelf replenishment                                                                                                                  |
| Display shelf    | Update          | Storage location where the accepted goods are physically placed and handed over to the sales group                                                                                                                              |

## 5. Conceptual data flow

To make it easier to trace the starting point and outputs of each area and the order content passed from `P-01` to `P-02`, the flow is divided into two diagrams: purchase planning and receiving inspection. Both are sequence diagrams whose vertical lines are processes, external parties, delegation target groups, and data stores.

### 5.1. Purchase planning (P-01)

```d2
shape: sequence_diagram

classes: {
  process_purchasing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_inventory: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  store_master: {
    shape: cylinder
    style: {
      fill: "#e8f5e9"
      stroke: "#43a047"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_inventory: {
    style: {
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

inventory_group: "📦 Inventory group\nP-05 to P-06" { class: process_inventory }
order_determination: "🧮 Determine order content\nP-01-01 (Shop representative)" { class: process_purchasing }
order_record_send: "📝 Record and send order\nP-01-02 (Shop representative)" { class: process_purchasing }
product_master: "📐 Product ledger" { class: store_master }
purchase_record: "📒 Purchase record" { class: store_transaction }
supplier: "🏭 Supplier" { class: actor }

inventory_group -> order_determination: "1. Replenishment request" { class: flow_inventory }
inventory_group -> order_determination: "2. ⚡ A replenishment request was received from the inventory group" { class: event_flow }
product_master -> order_determination: "3. Supplier and order unit" { class: read_flow }
order_determination -> order_record_send: "4. Order content to be approved" { class: flow_purchasing }
order_determination -> order_record_send: "5. ⚡ The shop representative approved the order content" { class: event_flow }
order_record_send -> purchase_record: "6. Order content" { class: flow_purchasing }
order_record_send -> supplier: "7. Order" { class: flow_purchasing }
```

See “Legend (common to this product)” in the CDFD overview for the legend. This diagram uses lines of information, lines reading from data stores, and dotted lines of starting events, and leaves the flow of goods out of scope. The inventory group is a delegation target whose inside is omitted, and the purchase record is a vertical line shared with the receiving inspection diagram.

### 5.2. Receiving inspection (P-02)

```d2
shape: sequence_diagram

classes: {
  process_purchasing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_sales: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  physical_store: {
    shape: rectangle
    style: {
      border-radius: 20
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_actor: {
    style: {
      stroke: "#607d8b"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  material_flow: {
    style: {
      stroke: "#6d4c41"
      stroke-width: 4
    }
  }
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

supplier: "🏭 Supplier" { class: actor }
receiving: "📥 Receive goods\nP-02-01 (Family user representative)" { class: process_purchasing }
inspection: "🔍 Inspect received goods\nP-02-02 (Family user representative)" { class: process_purchasing }
record_confirmation: "📝 Finalize purchase record\nP-02-03 (Family user representative)" { class: process_purchasing }
shelf_replenishment: "📦 Replenish shelves\nP-02-04 (Family user representative)" { class: process_purchasing }
return_handover: "↩️ Hand over returns\nP-02-05 (Shop representative)" { class: process_purchasing }
purchase_record: "📒 Purchase record" { class: store_transaction }
inventory_record: "📒 Inventory record" { class: store_transaction }
display_shelf: "🏬 Display shelf" { class: physical_store }
sales_group: "🛒 Sales group\nP-03 to P-04" { class: process_sales }

supplier -> receiving: "1. Delivery information" { class: flow_actor }
supplier -> receiving: "2. Delivered goods" { class: material_flow }
supplier -> receiving: "3. ⚡ Goods were delivered by the supplier" { class: event_flow }
purchase_record -> receiving: "4. Order content" { class: read_flow }
receiving -> inspection: "5. Matched delivery" { class: flow_purchasing }
receiving -> purchase_record: "6. Date and time of receipt, quantities" { class: flow_purchasing }
receiving -> inspection: "7. Goods to be inspected" { class: material_flow }
receiving -> inspection: "8. ⚡ The delivery was matched with the order content" { class: event_flow }
inspection -> record_confirmation: "9. Inspection result" { class: flow_purchasing }
inspection -> record_confirmation: "10. ⚡ The inspection was completed" { class: event_flow }
record_confirmation -> purchase_record: "11. Purchase content, inspection result" { class: flow_purchasing }
record_confirmation -> inventory_record: "12. Received quantities" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "13. Finalized result" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "14. Accepted goods exist" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "15. ⚡ There are accepted goods after the purchase record is finalized" { class: event_flow }
inspection -> shelf_replenishment: "16. Accepted goods" { class: material_flow }
purchase_record -> shelf_replenishment: "17. Finalized received quantities and acceptance results" { class: read_flow }
shelf_replenishment -> display_shelf: "18. Goods for the shelf" { class: material_flow }
shelf_replenishment -> sales_group: "19. Received quantities and acceptance results" { class: flow_purchasing }
record_confirmation -> return_handover: "20. Goods to be returned exist" { class: flow_purchasing }
record_confirmation -> return_handover: "21. ⚡ There are goods to be returned after the purchase record is finalized" { class: event_flow }
inspection -> return_handover: "22. Goods to be returned" { class: material_flow }
purchase_record -> return_handover: "23. Inspection results of goods to be returned" { class: read_flow }
return_handover -> purchase_record: "24. Return information" { class: flow_purchasing }
return_handover -> supplier: "25. Return notice" { class: flow_purchasing }
return_handover -> supplier: "26. Returned goods" { class: material_flow }
```

See “Legend (common to this product)” in the CDFD overview for the legend. In addition to lines of information, lines reading from data stores, and dotted lines of starting events, thick lines of the `material_flow` class draw the flow of goods, and the sales group is a delegation target whose inside is omitted. The numbers before the branch are 1 to 13; after the purchase record is finalized, the group completes normally when all applicable paths of the accepted goods path (14 to 19) and the return path (20 to 26) are completed.

## 6. Main inputs and outputs of individual processes

The following tables show the inputs each process receives, the outputs it hands over, and the data stores it reads and writes, with the same names as the lines in the conceptual data flow.

### 6.1. Purchase planning (P-01)

| Process ID | Process                 | Main inputs                                 | Main outputs                                       | Data store      |
| ---------- | ----------------------- | ------------------------------------------- | -------------------------------------------------- | --------------- |
| `P-01-01`  | Determine order content | Replenishment request, supplier, order unit | Order content to be approved                       | Product ledger  |
| `P-01-02`  | Record and send order   | Approved order content                      | Order to the supplier, record of the order content | Purchase record |

### 6.2. Receiving inspection (P-02)

| Process ID | Process                  | Main inputs                                                          | Main outputs                                                                        | Data store                        |
| ---------- | ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------- |
| `P-02-01`  | Receive goods            | Delivered goods, delivery information, order content                 | Matched delivery, goods to be inspected, date and time of receipt and quantities    | Purchase record                   |
| `P-02-02`  | Inspect received goods   | Goods to be inspected, matched delivery                              | Accepted goods, inspection result, goods to be returned                             | None                              |
| `P-02-03`  | Finalize purchase record | Inspection result                                                    | Purchase content, received quantities, finalized result of the purchase record      | Purchase record, inventory record |
| `P-02-04`  | Replenish shelves        | Accepted goods, finalized received quantities and acceptance results | Goods for the shelf, received quantities and acceptance results for the sales group | Purchase record, display shelf    |
| `P-02-05`  | Hand over returns        | Goods to be returned, inspection results of goods to be returned     | Returned goods, return notice, return information recorded in the purchase record   | Purchase record                   |

## 7. References to status transitions

This document only shows the following processes as triggers of status changes; STSD is the authoritative source for status names, conditions for being in a status, source statuses, target statuses, events, and transition conditions.

| Target  | Process that changes the status                                                                                                                         | Status definition (STSD) |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Order   | `P-01-02` Record and send order                                                                                                                         | `stsd-purchase`          |
| Product | `P-02-01` Receive goods, `P-02-02` Inspect received goods, `P-02-03` Finalize purchase record, `P-02-04` Replenish shelves, `P-02-05` Hand over returns | `stsd-product`           |

## 8. Key exceptions and delegation outside the group

### 8.1. Key exceptions

The following table shows, for each exception that stops the business in ordering and receiving, the range to stop and the condition for resuming.

| Exception ID | Target process | Detection condition                                                                                                                                       | Stopping range                                                                           | Handling in this group                                                                                                                                                                            | Condition to continue or resume                                                                                                                                                             |
| ------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E-01-01`    | `P-01-02`      | After the order was sent, the supplier replied that it cannot accept the order                                                                            | Receiving goods for the order, and resending the determined quantities to the supplier   | Return the order content to the shop representative as not yet determined, and hand over to the inventory group the quantities that need reconsideration                                          | After the shop representative approves an alternative supplier or quantities, resume from `P-01-01`                                                                                         |
| `E-02-01`    | `P-02-01`      | The corresponding order content cannot be uniquely identified from the delivery information                                                               | Inspection of the goods, record updates, shelf replenishment, and returns                | Do not pass the goods to inspection; present the delivery information and the candidate order content to the shop representative                                                                  | After the shop representative determines the corresponding order, resume from `P-02-01`                                                                                                     |
| `E-02-02`    | `P-02-03`      | Reading back cannot confirm that the purchase record matches the inspection result, or that the received quantities are reflected in the inventory record | Record updates not yet reflected for the goods, shelf replenishment, and return handover | Keep the records not yet finalized and the inspected goods separate, and retry the update and the read-back of `P-02-03` until both the purchase record and the inventory record can be confirmed | After the match of the purchase record and the received quantities in the inventory record are confirmed, accepted goods proceed to `P-02-04` and goods to be returned proceed to `P-02-05` |

### 8.2. Delegation outside the group

The following table shows where the matters that this group does not decide are delegated, and the conditions under which processing returns to this group.

| Delegated to            | Matter delegated                                                                                                                                          | Information handed over                                                                                                      | Condition for returning to this group                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `cdfd-inventory`        | Calculating inventory quantities, comparing sellable quantities with the replenishment criteria, and deciding what to replenish and the quantities needed | Inventory record, products and quantities that could not be ordered                                                          | A new or corrected replenishment request was passed to the purchasing group                                               |
| `cdfd-sales`            | Over-the-counter sales using the goods on the display shelf                                                                                               | Goods for the shelf, the finalized received quantities and acceptance results that `P-02-04` passes from the purchase record | The sales group returned a discrepancy between the received quantities and acceptance results and the goods for the shelf |
| `cdfd-uc-replenishment` | The order across inventory, purchasing, and sales, and the conditions for handing over                                                                    | Replenishment request, ordering and acceptance results, received quantities and acceptance results, goods for the shelf      | A decision to change the handover conditions between groups became necessary                                              |
