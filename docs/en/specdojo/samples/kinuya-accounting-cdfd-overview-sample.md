---
specdojo:
  id: specdojo:kinuya-accounting-cdfd-overview-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-overview-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-fact-ledger-sample
    - specdojo:kinuya-accounting-prj-scope-sample
  translated_from:
    locale: ja
    source_hash: fffec40645ea69a5a9d9887e6d6db8972b7a0475af61154d9d3f13c697cc13ba
    date: "2026-12-29"
---

# Conceptual Data Flow Diagram (Overview): Kinuya Accounting Bridge

The Kinuya accounting bridge is the business of passing the daily closing results of sales management to the books of the cloud accounting service each month and confirming that they match.

## 1. Purpose

As the big picture of the Kinuya accounting bridge, this document shows the four areas that support the monthly import, the data that they read and write, such as the account mapping table and the import log, and the handovers with sales management, the cloud accounting service, and the successor tax accountant.

## 2. Scope of application

- The scope is the business of the shop representative of Kinuya every month from January 2027 onward, consisting of the work from the finalization of the daily closing on the last business day of the month to the notification of the monthly confirmation report to the successor tax accountant, the preparation of the business day calendar beforehand (only the January 2027 part is done in the migration plan), and the fixing of deficiencies in the account mapping table that prevent the import.
- Out of scope are the one-time migration of the books ([[specdojo:kinuya-accounting-mip-index-sample|Migration Plan]]); the internal business of sales management, the cloud accounting service, and the successor tax accountant; the steps, branches, and handling of exceptions inside the areas (the bridge CDFD); and the definition and transitions of the import statuses (`stsd-closing-import` of the Status Definition (STSD)).
- Listing and searching the import log is not included as an independent business flow, and is treated as an operation that supports each area.
- AI agents are not used in the business. The division of decisions follows the premises in the [[specdojo:kinuya-accounting-prj-overview-sample|Project Overview]].

## 3. Process areas

The four process areas are combined into one process group, “Bridge”, because the shop representative carries out every area for the monthly import, and the areas hand over the same closings and import log. The following table is the authoritative source for the definitions of the areas, the diagram in “Conceptual data flow (overview)” for the handovers, and the bridge CDFD for the inside. Area IDs are not renumbered when an area is added or removed, and the order of the numbers has no meaning.

### 3.1. Bridge (P-01 to P-02, P-04 to P-05)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `P-01` | Monthly journal file creation | Turn the sales, sales on credit, purchases, and cash overages and shortages of the target month, and the fixes outstanding in the closings up to the previous month, into entries in the import format that are not registered in duplicate, without retyping them | Shop representative | The daily closing on the last business day of the month was finalized. For a month with no business days, it starts on the last day of the month. At year-end, it also starts when the reconciliation result of December was recorded. Only the preparation of the business day calendar (P-01-04) starts when the month began, or a non-business day changed |
| `P-02` | Import reconciliation | Keep a state in which the entries registered in the cloud accounting service match the file and it is known which closings are reconciled | Shop representative | The monthly journal file was finalized |
| `P-04` | Monthly confirmation report for the tax accountant | Let the successor tax accountant confirm, without opening the books, the import results of each month and that the outstanding credit balances match, and find differences without waiting for year-end | Shop representative | The monthly import was reconciled |
| `P-05` | Revision of the account mapping table | Keep a state in which every closing category is mapped to an account and tax category confirmed by the successor tax accountant | Shop representative | A category or account with no mapping was found |

## 4. Data stores

Master and configuration data is reference information that is corrected with the approval of the shop representative, and transaction data is records that increase with each monthly import. The daily closing results and outstanding credit balances of sales management and the general journal of the cloud accounting service are inside external parties, and are not included.

### 4.1. Master and configuration data

<!-- prettier-ignore -->
| Data store | Main content |
| --- | --- |
| Account mapping table | The account, subaccount, and tax category in the cloud accounting service for each closing category (cash sales, credit sales, credit payments received, purchases, and cash overages and shortages) and each account of the opening balances. The confirmation dates by the successor tax accountant |
| Business day calendar | The business days and non-business days (regular holidays and temporary closures) of each month |

### 4.2. Transaction data

<!-- prettier-ignore -->
| Data store | Main content |
| --- | --- |
| Monthly journal file | The entries of the target month in the import format, and the entry count, debit total, and credit total. Its generation sources are the daily closing results and the import log; only the reversal entries are created from previously imported files, so imported files are kept unchanged |
| Import log | The reconciliation result of each file; whether each closing (closing date and closing version) is reconciled, a duplicate registration, or unregistered; and the number of times each entry was registered. Months that ended with nothing to import, and out-of-year corrections of which the successor tax accountant was informed. _ASSUMPTION_: The status of a closing is distinguished by these three (missing fact M-01 of the [[specdojo:kinuya-accounting-prj-fact-ledger-sample\|Fact Ledger]], `PJR-KA02`) |
| Monthly confirmation report | The entry count and totals of the target month, the list of corrections and reversals, out-of-year corrections, months with nothing to import, the reconciliation result of the outstanding credit balances, and the notification date. Its generation sources are the import log and the reconciliation of outstanding credit balances |

## 5. Conceptual data flow (overview)

This document adopts the process-group style. Because there is one group, one diagram shows the representative node “Bridge” and its handovers with the data stores and external parties.

Handovers between the bridge and the external parties and data

```d2
direction: down

classes: {
  process_bridge: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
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
  flow_bridge: {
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
  review_flow: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

sales_mgmt: "🏪 Sales management" { class: actor }
next_advisor: "🧑‍💼 Successor tax accountant" { class: actor }
calendar: "📅 Business day calendar" { class: store_master }
account_map: "📐 Account mapping table" { class: store_master }
bridge: "🔁 Bridge\nP-01 to P-02, P-04 to P-05" { class: process_bridge }
journal_file: "📄 Monthly journal file" { class: store_transaction }
import_log: "📒 Import log" { class: store_transaction }
advisor_report: "📄 Monthly confirmation report" { class: store_transaction }
cloud: "☁️ Cloud accounting service" { class: actor }

sales_mgmt -> bridge: "Latest daily closing results up to the target month and month-end outstanding credit balance" { class: flow_actor }
calendar -> bridge: "Business days" { class: read_flow }
calendar <- bridge: "Entry and revision of business days and non-business days" { class: review_flow }
account_map -> bridge: "Account mapping" { class: read_flow }
account_map <- bridge: "Mapping revision and confirmation date" { class: review_flow }
next_advisor -> bridge: "Mapping confirmation result" { class: flow_actor }
next_advisor <- bridge: "Request to confirm the mapping" { class: flow_bridge }
next_advisor <- bridge: "Notification of the confirmation report" { class: flow_bridge }
next_advisor <- bridge: "Out-of-year corrections" { class: flow_bridge }
bridge -> journal_file: "Monthly entries" { class: flow_bridge }
bridge <- journal_file: "Original entries to reverse" { class: read_flow }
bridge -> import_log: "Reconciliation result, registration results by closing and by entry, months with nothing to import, out-of-year corrections already informed" { class: flow_bridge }
bridge -> advisor_report: "Monthly confirmation report" { class: flow_bridge }
bridge -> cloud: "Journal import file" { class: flow_bridge }
bridge -> cloud: "Accounts to add" { class: flow_bridge }
cloud -> bridge: "Registered entry count, totals, and descriptions, and accounts receivable balance" { class: flow_actor }
```

The closing results of sales management enter the cloud accounting service only through the bridge. The closings up to the previous month are also read in order to find corrections made after the import and unregistered closings. The symbols follow “Legend (common to this product)”, and the line types used are `flow_bridge`, `flow_actor`, `read_flow`, and `review_flow`. The flow of goods is out of scope, and input from the shop representative, who is the owner, is omitted.

## 6. List of detailed CDFDs

This document defines the boundary between the bridge and the outside, and the CDFD by process group defines the processes, order, and exceptions inside the group. The Status Definition `stsd-closing-import` (not created) is the authoritative source for the statuses of the closings and the monthly journal file.

### 6.1. CDFDs by process group

The following CDFD defines the inside of the bridge.

<!-- prettier-ignore -->
| Process group | Areas it contains | CDFD by process group |
| --- | --- | --- |
| Bridge | `P-01` to `P-02`, `P-04` to `P-05` | [[specdojo:kinuya-accounting-cdfd-bridge-sample\|Conceptual Data Flow Diagram (Bridge)]] |

### 6.2. CDFDs by use case

None is provided, because there is one group and no business spans multiple groups.

## 7. Legend (common to this product)

The notation is D2. Follow the notation rulebook below for each kind of diagram, and use the same shapes and colors in both kinds.

- Overview: [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]]. Lines do not mean the execution order or that they are passed every time, and an update line includes reading before the update.
- CDFD by process group: [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]. The top-to-bottom arrangement and the numbers represent the order.

```d2
direction: down

classes: {
  process_bridge: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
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
  flow_bridge: {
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
  review_flow: {
    style: {
      stroke: "#ef6c00"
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

actor_node: "🧑‍💼 External party" { class: actor }
master_store: "📐 Master and configuration data" { class: store_master }
bridge_node: "🔁 Process (bridge)" { class: process_bridge }
transaction_store: "📒 Transaction data" { class: store_transaction }

actor_node -> bridge_node: "Information from external party" { class: flow_actor }
actor_node -> bridge_node: "1. ⚡ Starting event" { class: event_flow }
master_store -> bridge_node: "Read from data store" { class: read_flow }
master_store <- bridge_node: "Revision of reference information" { class: review_flow }
bridge_node -> transaction_store: "Information from process" { class: flow_bridge }
```

<!-- prettier-ignore -->
| Concept | Shape / line | Class and color (fill / line) | Diagrams that use it | Example emoji |
| --- | --- | --- | --- | --- |
| Process (bridge) | Rounded rectangle | `process_bridge`, orange (`#fff3e0` / `#ef6c00`) | Both | 🔁. For individual processes, emoji that conveys the business |
| Data store (master and configuration data) | Cylinder | `store_master`, light green (`#e8f5e9` / `#43a047`) | Both | 📐, 📅 |
| Data store (transaction data) | Cylinder | `store_transaction`, medium green (`#c8e6c9` / `#2e7d32`) | Both | 📒, 📄 |
| External party | Rectangle | `actor`, gray (`#f5f7fa` / `#607d8b`) | Both | 🏪, ☁️, 🧑‍💼 |
| Line of information leaving a process | Solid line of thickness 2 | `flow_bridge`, orange (`#ef6c00`) | Both | — |
| Line of information leaving an external party | Solid line of thickness 2 | `flow_actor`, gray (`#607d8b`) | Both | — |
| Line reading from a data store | Solid line of thickness 1 | `read_flow`, light gray (`#78909c`) | Both | — |
| Line of a revision of reference information | Dotted line of thickness 2 | `review_flow`, orange (`#ef6c00`) | Both | — |
| Line of a starting event | Dotted line of thickness 2 | `event_flow`, yellow (`#f9a825`) | By process group | ⚡ |

Enclosures of business groupings, physical storage, and lines of the flow of goods are not used in the diagrams of this product.

## 8. Unresolved matters

Neither changes the division into areas or the diagrams in this document. They are decided before the import for January 2027.

| Open question                                                                                                                                                                                                | Impact                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: The definition and transitions of the import statuses. `stsd-closing-import` has not been created (missing fact M-01 of the ledger, `PJR-KA02`)                                                 | “References to status transitions” in the bridge CDFD. Until it is created, the status of a closing is identified by its reconciliation result in the import log |
| _UNDECIDED_: The tax category to assign to transactions of a tax-exempt business. The successor tax accountant decides it in the preparation for the migration (missing fact M-06 of the ledger, `PJR-KA03`) | The values of the tax categories in the account mapping table. Until decided, P-01 cannot create entries                                                         |
