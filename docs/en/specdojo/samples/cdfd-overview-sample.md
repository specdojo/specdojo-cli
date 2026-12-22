---
specdojo:
  id: specdojo:cdfd-overview-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-overview-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 67c709d44aa3f024436643ea5471ab4768c77d996ba31849e6019e4c0c7a8743
    date: "2026-12-23"
---

# Conceptual Data Flow Diagram (Overview): Kinuya Candy Shop Sales Management

This document is the overview of the conceptual data flow diagrams (CDFD) for the shop operations of Kinuya Candy Shop, and organizes the business processes from purchasing to over-the-counter sales, inventory management, credit management for regular customers, and daily and monthly closing.

## 1. Purpose

As the big picture of the sales management business of Kinuya Candy Shop, this document shows the relationship between the five process groups of purchasing, sales, inventory, customer, and closing and the data that they read and write.

## 2. Scope of application

- The scope is the whole of the shop operations in a single shop, from purchase planning to receiving goods, over-the-counter sales, inventory checks and replenishment decisions, registration of regular customers and credit settlement, and daily closing and monthly revision.
- This document covers the division into process areas and the handovers between areas and data stores. The inside of each area (the steps for operating the register, the items to record, the processing for discounts and cancellations, and the recovery steps for missed entries) is out of scope, and is detailed in the CDFDs by process group.
- The Status Definition (STSD) is the authoritative source for status names, meanings, conditions for being in a status, source statuses, target statuses, events, and transition conditions; the detailed CDFDs (CDFDs by process group and CDFDs by use case) only refer to it.
- Lookup operations that do not change records, such as searching for products, looking up inventory, and looking up outstanding credit balances, are not included as independent business flows, and are treated as auxiliary operations that support each area. E-commerce, multiple shops, full accounting, and system integration with suppliers are out of scope.
- The division of responsibilities among the shop representative, the family user representative, and the system follows the [[specdojo:prj-overview-sample|Project Overview]]. The shop representative is responsible for replenishment decisions, approval of sales on credit, and finalization of the closing. The family user representative is responsible for shopkeeping, and the system supports recording and checking.

## 3. Process areas

The business combines 10 process areas into five process groups. The tables in this document are the authoritative source for the division into areas, the diagram in this document for the handovers, and the CDFDs by process group for the details inside the areas.

### 3.1. Purchasing (P-01 to P-02)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-01` | Purchase planning | Determine what to replenish and the quantities to match the order units, and place orders with the suppliers. | Shop representative | A replenishment request was received from inventory |
| `P-02` | Receiving inspection | Inspect the delivered goods, put them on the display shelf, and update the purchase record and the inventory record. | Family user representative (accountable: shop representative) | Goods were delivered by the supplier |

### 3.2. Sales (P-03 to P-04)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-03` | Over-the-counter sales | Record cash sales, and hand over the goods to the customer. | Family user representative (accountable: shop representative) | A customer brought goods from the sales floor and asked to check out |
| `P-04` | Credit sales | Check the credit limit and the balance, and then record the credit sale. | Shop representative | A regular customer asked to buy on credit |

### 3.3. Inventory (P-05 to P-06)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-05` | Inventory check | Reflect the quantity sold in the inventory record, so that the current inventory can be checked together with the received quantity reflected by the purchasing group. | Family user representative (accountable: shop representative) | A sale was recorded |
| `P-06` | Replenishment decision | Identify the products that fell below the replenishment criteria, and decide what to replenish and the quantities. | Shop representative | Inventory fell below the replenishment criteria |

### 3.4. Customer (P-07 to P-08)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-07` | Customer registration | Register the information and credit limit of a regular customer, so that it can be decided whether a credit sale is possible. | Shop representative | A regular customer asked to use credit |
| `P-08` | Credit settlement | Accept payment of the outstanding credit balance, and update the balance. | Shop representative | A regular customer offered to pay the credit |

### 3.5. Closing (P-09 to P-10)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-09` | Daily closing | Compare the sales, purchasing, inventory, and credit of the day, check the discrepancies, and finalize the closing. | Shop representative | The shop closed for the day |
| `P-10` | Monthly revision | Report the monthly sales, stockouts, and outstanding credit balances, and revise the selling prices, replenishment criteria, and credit limits. | Shop representative | The closing at the end of the month was finalized |

## 4. Data stores

This section shows the data stores that shop operations read and write, divided into master and configuration data, which is reference information updated by approved revisions, and transaction data, which is records updated at each sale, purchase, and closing. The current storage locations are the notebooks beside the register and the memory of the shop representative. Because the storage locations after systematization are undecided, the “Main storage location” column contains `_UNDECIDED_`.

The regular customer notebook is a physical medium shared by the customer ledger and the credit ledger, and the sales notebook is one shared by the sales record and the daily closing record. The two data stores that share a notebook are separate authoritative sources, with the dedicated fields in the notebook as the logical boundary. The tablet in the shop itself is a candidate storage location and is not treated as a data store. The display shelf, which is physical storage, is listed as an exception at the end of the transaction data table so that it can be placed in the diagram, but it does not belong to the transaction data.

### 4.1. Master and configuration data

<!-- prettier-ignore -->
| Data store | Main content | Main storage location |
| --- | --- | --- |
| Product ledger | Product name, selling price, replenishment criteria, supplier, order unit | Product notebook (current),<br>_UNDECIDED_: storage location after systematization |
| Customer ledger | Names and credit limits of regular customers | Customer field of the regular customer notebook (shares the medium with the credit ledger),<br>_UNDECIDED_: storage location after systematization |

### 4.2. Transaction data

<!-- prettier-ignore -->
| Data store | Main content | Main storage location |
| --- | --- | --- |
| Sales record | Date and time of sale, product, quantity, amount, payment category (cash or credit) | Sales line item field of the sales notebook (shares the medium with the daily closing record),<br>_UNDECIDED_: storage location after systematization |
| Purchase record | Order date, supplier, product, quantity, receiving date, purchase amount | Purchase notebook (current),<br>_UNDECIDED_: storage location after systematization |
| Inventory record | Current inventory of each product, history of goods received and issued | Memory of the shop representative (current),<br>_UNDECIDED_: storage location after systematization |
| Credit ledger | Credit sales, settlements, and balance of each customer | Credit field of the regular customer notebook (shares the medium with the customer ledger),<br>_UNDECIDED_: storage location after systematization |
| Daily closing record | Sales, purchase amount, inventory discrepancies, and total outstanding credit balance of each day | Daily closing field at the end of the sales notebook (shares the medium with the sales record),<br>_UNDECIDED_: storage location after systematization |
| Monthly report | Sales, number of stockouts, outstanding credit balances, and content of the revision of each month | Not created (current),<br>_UNDECIDED_: storage location after systematization |
| Display shelf | The physical goods displayed in the shop | The display shelf in the shop (physical storage) |

## 5. Conceptual data flow (overview)

This document adopts the process-group style, in which the process groups are the representative nodes, and shows the handovers between the five groups and the data stores. Because there are 14 nodes in total (5 representative nodes, 8 data stores, and 1 physical storage), they are shown in one diagram. As business groupings, purchasing, sales, and inventory, which purchase and sell goods, are enclosed as the “Flow of goods”, and customer and closing, which handle the credit of regular customers and the closing of the shop, are enclosed as “Credit and closing”. The “Flow of goods” contains the display shelf, purchase record, inventory record, and sales record, and “Credit and closing” contains the customer ledger, credit ledger, daily closing record, and monthly report. The product ledger, which four of the five groups use, is placed outside the groupings.

Relationship of the data from purchasing to sales and closing

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
      font-color: "#000000"
    }
  }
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
  process_customer: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e0f7fa"
      stroke: "#00838f"
      font-color: "#000000"
    }
  }
  process_closing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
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
  flow_customer: {
    style: {
      stroke: "#00838f"
      stroke-width: 2
    }
  }
  flow_closing: {
    style: {
      stroke: "#c2185b"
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
  review_flow: {
    style: {
      stroke: "#c2185b"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

supplier: "🏭 Supplier" {
  class: actor
}
product_master: "📐 Product ledger" {
  class: store_master
}
customer: "🧑 Customer" {
  class: actor
}
goods_flow: "Flow of goods" {
  class: area
  purchasing: "🚚 Purchasing\nP-01 to P-02" {
    class: process_purchasing
  }
  sales: "🛒 Sales\nP-03 to P-04" {
    class: process_sales
  }
  inventory: "📦 Inventory\nP-05 to P-06" {
    class: process_inventory
  }
  display_shelf: "🏬 Display shelf" {
    class: physical_store
  }
  purchase_record: "📒 Purchase record" {
    class: store_transaction
  }
  inventory_record: "📒 Inventory record" {
    class: store_transaction
  }
  sales_record: "📒 Sales record" {
    class: store_transaction
  }
}
credit_and_closing: "Credit and closing" {
  class: area
  customer_management: "👥 Customer\nP-07 to P-08" {
    class: process_customer
  }
  closing: "🧮 Closing\nP-09 to P-10" {
    class: process_closing
  }
  customer_master: "📐 Customer ledger" {
    class: store_master
  }
  credit_ledger: "📒 Credit ledger" {
    class: store_transaction
  }
  daily_closing_record: "📒 Daily closing record" {
    class: store_transaction
  }
  monthly_report: "📊 Monthly report" {
    class: store_transaction
  }
}

product_master -> goods_flow.purchasing: "Supplier and order unit" { class: read_flow }
goods_flow.purchasing <- goods_flow.inventory: "Replenishment request" { class: flow_inventory }
supplier <- goods_flow.purchasing: "Order" { class: flow_purchasing }
supplier -> goods_flow.purchasing: "Goods" { class: material_flow }
goods_flow.purchasing -> goods_flow.display_shelf: "Goods" { class: material_flow }
goods_flow.purchasing -> goods_flow.purchase_record: "Purchase information" { class: flow_purchasing }
goods_flow.purchasing -> goods_flow.inventory_record: "Received quantity" { class: flow_purchasing }
goods_flow.purchasing -> goods_flow.sales: "Received quantity and acceptance result" { class: flow_purchasing }
customer -> goods_flow.sales: "Purchase request and payment" { class: flow_actor }
goods_flow.display_shelf -> goods_flow.sales: "Goods" { class: material_flow }
goods_flow.sales -> customer: "Goods" { class: material_flow }
product_master -> goods_flow.sales: "Selling price" { class: read_flow }
credit_and_closing.customer_master -> goods_flow.sales: "Credit limit" { class: read_flow }
goods_flow.sales <- credit_and_closing.credit_ledger: "Outstanding credit balance" { class: read_flow }
goods_flow.sales -> goods_flow.sales_record: "Sales information" { class: flow_sales }
goods_flow.sales -> credit_and_closing.credit_ledger: "Credit sale information" { class: flow_sales }
goods_flow.sales_record -> goods_flow.inventory: "Quantity sold" { class: read_flow }
product_master -> goods_flow.inventory: "Replenishment criteria" { class: read_flow }
goods_flow.inventory -> goods_flow.inventory_record: "Quantity issued by sales" { class: flow_inventory }
customer -> credit_and_closing.customer_management: "Registration request and credit payment" { class: flow_actor }
credit_and_closing.credit_ledger -> credit_and_closing.customer_management: "Outstanding credit balance" { class: read_flow }
credit_and_closing.customer_management -> credit_and_closing.customer_master: "Customer information and credit limit" { class: flow_customer }
credit_and_closing.customer_management -> credit_and_closing.credit_ledger: "Settlement record" { class: flow_customer }
goods_flow.sales_record -> credit_and_closing.closing: "Sales of the day" { class: read_flow }
goods_flow.purchase_record -> credit_and_closing.closing: "Purchase amount of the day" { class: read_flow }
goods_flow.inventory_record -> credit_and_closing.closing: "Inventory discrepancies" { class: read_flow }
credit_and_closing.credit_ledger -> credit_and_closing.closing: "Total outstanding credit balance" { class: read_flow }
credit_and_closing.closing -> credit_and_closing.daily_closing_record: "Daily closing" { class: flow_closing }
credit_and_closing.closing -> credit_and_closing.monthly_report: "Monthly sales, stockouts, and outstanding credit balances" { class: flow_closing }
credit_and_closing.closing -> product_master: "Revision of selling prices and replenishment criteria" { class: review_flow }
credit_and_closing.closing -> credit_and_closing.customer_master: "Revision of credit limits" { class: review_flow }
```

The diagram shows how the five groups of purchasing, sales, inventory, customer, and closing hand over goods and payments, and read and write ledgers and records, to support shop operations. The symbols follow “Legend (common to this product)”: lines of information are in the color of the group they leave, thin gray lines are lines reading from data stores, thick brown lines are the flow of goods, and dotted lines are revisions made by closing.

Because the shop representative and the family user representative are the owners of areas, this diagram omits the input that areas receive directly from their owners, including replenishment decisions, approval of sales on credit, and finalization of the closing.

## 6. List of detailed CDFDs

This document is detailed in two kinds of documents: CDFDs by process group and CDFDs by use case. A CDFD by process group defines the processes, starting events, exceptions, recovery, and reads and writes of data stores inside a group, and a CDFD by use case defines only the order and handover conditions between groups.

### 6.1. CDFDs by process group

The following table shows the CDFD by process group to which each area belongs. Each area belongs to exactly one CDFD by process group.

<!-- prettier-ignore -->
| Process group | Areas it contains | CDFD by process group |
| --- | --- | --- |
| Purchasing | `P-01` to `P-02` | `cdfd-purchasing` |
| Sales | `P-03` to `P-04` | `cdfd-sales` |
| Inventory | `P-05` to `P-06` | `cdfd-inventory` |
| Customer | `P-07` to `P-08` | `cdfd-customer` |
| Closing | `P-09` to `P-10` | `cdfd-closing` |

### 6.2. CDFDs by use case

The following table shows the business that spans multiple process groups and needs its order and handover conditions defined. A CDFD by use case refers to the CDFDs by process group without restating the processes inside the groups. Business that closes within a single group, such as customer registration and daily closing, is covered in the CDFD by process group. When it becomes necessary to define the order and handover conditions between such business and other groups, a CDFD by use case is added at that point.

<!-- prettier-ignore -->
| Case ID | Use case | Business purpose | Process groups it spans | CDFD by use case |
| --- | --- | --- | --- | --- |
| `C-01` | From credit sale to settlement | Define the handovers from checking the credit limit, recording the credit sale, and settlement to the monthly revision of credit limits | Sales → Customer → Closing | `cdfd-uc-credit-sales` |
| `C-02` | From stockout to replenishment | Define the handovers from the replenishment decision for inventory, ordering, and receiving inspection to shelf replenishment | Inventory → Purchasing → Sales | `cdfd-uc-replenishment` |

## 7. Legend (common to this product)

This section shows the correspondence of node shapes, colors, and emoji that all CDFDs of this product (this document, the CDFDs by process group, and the CDFDs by use case) refer to in common. The individual CDFDs do not restate the definitions in this section, and only refer to it.

D2 (the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]]) is adopted as the notation of the diagrams. The overview is laid out vertically with `direction: down`, and the CDFDs by process group and by use case are drawn with `sequence_diagram`. In the overview, the process nodes are the representative nodes of the five process groups, and each row of the list of data stores is a node. Colors and lines follow “Rules for colors and lines” in the D2 Notation Rulebook, and this section fixes the assignment of colors to process groups and the emoji.

The overview encloses business groupings with a light gray frame, and puts in each grouping the data stores and physical storage that its groups mainly read and write. A CDFD by process group uses a vertical lifeline for each process (with the owner added to its heading), external party, delegation target group, and data store, and represents a starting event as a dotted line with ⚡ to the process it starts. The samples of the enclosure and line types are placed in the legend diagram of this section together with the samples of the nodes, and no legend is placed in the individual diagrams.

Arrows are handovers of information or execution requests, and in the overview they do not mean the execution order or that they are passed every time. In the CDFDs by process group and by use case, the order is represented by the top-to-bottom arrangement of the arrows, and the CDFDs by process group also put a step number at the beginning of each handover label. An update line includes reading before the update. Hidden lines for layout control do not represent handovers.

In the overview diagram, starting events and owners are placed in the tables of the process areas and omitted from the diagram. The shop representative and the family user representative are the owners of areas, and only the customer and the supplier, who are outside the scope, are external parties.

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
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
  process_closing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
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
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_sales: {
    style: {
      stroke: "#1565c0"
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
  review_flow: {
    style: {
      stroke: "#c2185b"
      stroke-width: 2
      stroke-dash: 5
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

actor_node: "🧑 External party" {
  class: actor
}
event_node: "⚡ Starting event" {
  class: event
}
sales_node: "🛒 Process (color of sales)" {
  class: process_sales
}
closing_node: "🧮 Process (color of closing)" {
  class: process_closing
}
master_store: "🗄️ Master and configuration data" {
  class: store_master
}
transaction_store: "🗄️ Transaction data" {
  class: store_transaction
}
physical_store_node: "🏬 Physical storage" {
  class: physical_store
}
area_sample: "Business grouping" {
  class: area
}

actor_node -> sales_node: "Information from external party" { class: flow_actor }
event_node -> sales_node: "Starting event" { class: event_flow }
sales_node -> transaction_store: "Information (color of source group)" { class: flow_sales }
sales_node -> physical_store_node: "Flow of goods" { class: material_flow }
transaction_store -> closing_node: "Read from data store" { class: read_flow }
closing_node -> master_store: "Revision" { class: review_flow }
# For layout control (not a handover). Place the sample of the enclosure on the bottom row to limit the width of the diagram
physical_store_node -> area_sample: {style.opacity: 0}
```

<!-- prettier-ignore -->
| Concept | Shape / line | Class and color (fill / line) | Example emoji |
| --- | --- | --- | --- |
| Process (purchasing) | Rounded rectangle (`style.border-radius: 8`) | `process_purchasing`, orange (`#fff3e0` / `#ef6c00`) | Emoji that conveys the business (e.g. 🚚) |
| Process (sales) | Same as above | `process_sales`, blue (`#e3f2fd` / `#1565c0`) | e.g. 🛒 |
| Process (inventory) | Same as above | `process_inventory`, purple (`#f3e5f5` / `#7b1fa2`) | e.g. 📦 |
| Process (customer) | Same as above | `process_customer`, teal (`#e0f7fa` / `#00838f`) | e.g. 👥 |
| Process (closing) | Same as above | `process_closing`, magenta (`#fce4ec` / `#c2185b`) | e.g. 🧮 |
| Starting event (start and end in CDFDs by use case) | Hexagon (`shape: hexagon`) | `event`, yellow (`#fffde7` / `#f9a825`) | ⚡ |
| Data store (master and configuration data) | Cylinder (`shape: cylinder`) | `store_master`, light green (`#e8f5e9` / `#43a047`) | Emoji that conveys what is stored (e.g. 📐) |
| Data store (transaction data) | Cylinder (`shape: cylinder`) | `store_transaction`, medium green (`#c8e6c9` / `#2e7d32`) | Emoji that conveys what is stored (e.g. 📒) |
| Physical storage | Rectangle with large rounded corners (`style.border-radius: 20`) | `physical_store`, medium green (same as transaction data) | Emoji that conveys the storage place (e.g. 🏬) |
| External party | Rectangle (`shape: rectangle`) | `actor`, gray (`#f5f7fa` / `#607d8b`) | Emoji that conveys the party (e.g. 🧑) |
| Business grouping (overview) | Container. Contains representative nodes and the data stores and physical storage that they mainly read and write | `area`, light gray (`#fafafa` / `#9e9e9e`) | None |
| Flow of information | Labeled line (thickness 2). Returns in the overview are `<-` | `flow_<group>` of the group it leaves; `flow_actor` (`#607d8b`) from an external party | — |
| Line reading from a data store | Labeled thin line (thickness 1) | `read_flow` (`#78909c`) | — |
| Flow of goods | Labeled thick line (thickness 4) | `material_flow` (`#6d4c41`) | — |
| Revision | Dotted line from closing to the product ledger or the customer ledger (thickness 2) | `review_flow`, color of closing (`#c2185b`) | — |
| Line of a starting event | Dotted line to the process it starts, in CDFDs by process group (thickness 2). A number and ⚡ at the beginning of the name | `event_flow` (`#f9a825`) | ⚡ |

The color coding of data stores represents business subcategories within the broad category “data store”. Master and configuration data means relatively stable reference information that other processes refer to (product ledger, customer ledger). Transaction data means records updated each time a business activity takes place (sales record, purchase record, inventory record, credit ledger, daily closing record, monthly report). Physical storage is a storage location of physical items and does not belong to either category. Using the same color for physical storage as for transaction data is an exception made to place it in the diagram, as described in “Data stores”, and does not mean that it belongs to the category.

## 8. Unresolved matters

<!-- prettier-ignore -->
| Open question | Impact |
| --- | --- |
| _UNDECIDED_: Storage location of each data store after systematization (in the tablet, in the cloud, or together with paper) | The storage location column of “Data stores”, and the recording and recovery steps in the CDFDs by process group |
