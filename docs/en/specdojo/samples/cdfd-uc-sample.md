---
specdojo:
  id: specdojo:cdfd-uc-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-uc-rulebook
  based_on:
    - specdojo:cdfd-overview-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 02be54311b4081de67163ae67b5f3cdb7fa36610e81e1eedcfb2c9a5126809fa
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (by Use Case): From Stockout to Replenishment

This document shows, for case `C-02` “From stockout to replenishment” in the [[specdojo:cdfd-overview-sample|Conceptual Data Flow Diagram (Overview)]] of Kinuya Candy Shop, the flow through inventory, purchasing, and sales, and the information and products handed over. When created as a product deliverable, its ID is `cdfd-uc-replenishment`.

## 1. Purpose

To replenish products that ran out so that they can be sold on the sales floor, this document shows the flow from the replenishment decision for inventory, through purchasing, until sales takes over the products.

## 2. Scope of application

- **Scope**: For `C-02` “From stockout to replenishment” in a single shop, this document covers from when inventory falls below the replenishment criteria, through inventory (`P-05` to `P-06`) → purchasing (`P-01` to `P-02`) → sales (`P-03` to `P-04`), to when the accepted goods are placed on the display shelf and sales can handle the products.
- **Out of scope**: The inside of each group (left to `cdfd-inventory`, `cdfd-purchasing`, and `cdfd-sales`), the status definitions and transitions of products (left to `stsd-product`), the division of responsibilities among the shop representative, the family user representative, and the system (see the [[specdojo:cdfd-overview-sample|CDFD overview]]), and auxiliary operations, screens, storage methods, and communication with suppliers are not covered.

## 3. Process areas

Case `C-02` spans the three groups of inventory, purchasing, and sales in this order. The CDFD overview is the authoritative source for the division into areas and the names, this section for the role of each group, and the diagram for the handovers. Because other cases also pass through each group, each is drawn as 1 representative node.

### 3.1. Inventory (P-05 to P-06)

| Order | Process group or category | Areas it contains | Role across groups                                                                                                                                                                        | Reference        |
| ----- | ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 1     | Inventory                 | `P-05` to `P-06`  | Decides what to replenish and the quantities by the replenishment criteria in the product ledger, and passes the replenishment request approved by the shop representative to purchasing. | `cdfd-inventory` |

### 3.2. Purchasing (P-01 to P-02)

| Order | Process group or category | Areas it contains | Role across groups                                                                                                                                                                                                                        | Reference         |
| ----- | ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| 2     | Purchasing                | `P-01` to `P-02`  | Orders and receives goods with the quantities of the replenishment request matched to the order units, records the acceptance result and the received quantity, and places the accepted goods that match the record on the display shelf. | `cdfd-purchasing` |

### 3.3. Sales (P-03 to P-04)

| Order | Process group or category | Areas it contains | Role across groups                                                                                                                                         | Reference    |
| ----- | ------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 3     | Sales                     | `P-03` to `P-04`  | Compares the accepted goods placed on the display shelf with the finalized received quantity and acceptance result, and takes them over as goods for sale. | `cdfd-sales` |

## 4. Data stores

From the CDFD overview, this section shows only the authoritative sources read or updated in this case, with the same names and categories.

### 4.1. Master and configuration data

| Data store     | Related participating units | Use across groups                                                                                                                                     |
| -------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product ledger | Inventory, purchasing       | Inventory refers to the replenishment criteria to identify what to replenish, and purchasing refers to the supplier and order unit to place the order |

### 4.2. Transaction data

| Data store       | Related participating units | Use across groups                                                                                                                                |
| ---------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inventory record | Inventory, purchasing       | Inventory refers to the inventory quantity for the replenishment decision, and purchasing reflects the received quantity that it passes to sales |
| Display shelf    | Purchasing, sales           | The accepted goods are placed on it, and sales takes over the goods for the shelf (physical storage)                                             |

## 5. Conceptual data flow

### 5.1. From stockout to shelf replenishment

Inventory passes the approved replenishment request to purchasing, purchasing records the received quantity and places the accepted goods on the display shelf, and sales takes over the goods for the shelf.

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
  process_inventory: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  physical_store: {
    shape: rectangle
    style: {
      border-radius: 20
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_sales: {
    style: {
      stroke: "#1565c0"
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

start: "⚡ Inventory fell below\nthe replenishment criteria" { class: event }
inventory: "📦 Inventory\nP-05 to P-06" { class: process_inventory }
purchasing: "🚚 Purchasing\nP-01 to P-02" { class: process_purchasing }
sales: "🛒 Sales\nP-03 to P-04" { class: process_sales }
product_master: "📐 Product ledger" { class: store_master }
inventory_record: "📒 Inventory record" { class: store_transaction }
display_shelf: "🏬 Display shelf" { class: physical_store }
end: "⚡ Sales can handle\nthe goods for the shelf" { class: event }

start -> inventory: "Start condition" { class: event_flow }
product_master -> inventory: "Replenishment criteria" { class: read_flow }
inventory_record -> inventory: "Inventory quantity" { class: read_flow }
inventory -> purchasing: "Replenishment request (product, quantity, and approval)" { class: flow_inventory }
product_master -> purchasing: "Supplier and order unit" { class: read_flow }
purchasing -> inventory_record: "Received quantity" { class: flow_purchasing }
purchasing -> display_shelf: "Accepted goods" { class: material_flow }
purchasing -> sales: "Received quantity and acceptance result" { class: flow_purchasing }
display_shelf -> sales: "Goods for the shelf" { class: material_flow }
sales -> end: "Result of taking over the goods for sale" { class: flow_sales }
```

See “Legend (common to this product)” in the [[specdojo:cdfd-overview-sample|CDFD overview]] for the legend. In addition to lines of information, lines reading from data stores, and dotted lines of starting events, thick lines of the `material_flow` class draw the flow of goods in this diagram. The purchase record, which only purchasing reads and writes, is left to `cdfd-purchasing` and omitted from this diagram. The next diagram also uses the same representative nodes for inventory, purchasing, and sales.

### 5.2. Returns in exceptions

Purchasing returns to inventory the shortages in the replenishment request and the quantity that needs reconsideration after the supplier replied that it cannot accept the order. Sales returns mismatches in the acceptance result or the placement on the sales floor to purchasing. The side to which they are returned presents again the information that it filled in or decided again. When the supplier cannot accept the order, inventory presents the replenishment request again after the shop representative approves an alternative supplier or quantity, and purchasing resumes from determining the order content.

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
  process_inventory: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_sales: {
    style: {
      stroke: "#1565c0"
      stroke-width: 2
    }
  }
  flow_inventory: {
    style: {
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
}

inventory: "📦 Inventory\nP-05 to P-06" { class: process_inventory }
purchasing: "🚚 Purchasing\nP-01 to P-02" { class: process_purchasing }
sales: "🛒 Sales\nP-03 to P-04" { class: process_sales }

purchasing -> inventory: "Missing items, candidate products, sellable quantity, and replenishment criteria" { class: flow_purchasing }
inventory -> purchasing: "Corrected and reapproved replenishment request" { class: flow_inventory }
purchasing -> inventory: "Order not accepted, and quantity that needs reconsideration" { class: flow_purchasing }
inventory -> purchasing: "Replenishment request with an approved alternative supplier or quantity" { class: flow_inventory }
sales -> purchasing: "Quantity discrepancy, acceptance result not yet finalized, and placement status" { class: flow_sales }
purchasing -> sales: "Received quantity and acceptance result, compared and with placement checked" { class: flow_purchasing }
```

See the [[specdojo:cdfd-overview-sample|CDFD overview]] for the legend. This diagram draws only the lines of information returned in exceptions. Data stores and the flow of products are shown in the normal diagram.
