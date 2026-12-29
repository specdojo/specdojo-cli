---
specdojo:
  id: specdojo:kinuya-accounting-cdfd-bridge-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-fact-ledger-sample
    - specdojo:kinuya-accounting-cdfd-overview-sample
  translated_from:
    locale: ja
    source_hash: e638dc7990846244e822828b4d7d64a7d5a6d6d555fb2be06522c89ab604a66f
    date: "2026-12-29"
---

# Conceptual Data Flow Diagram (by Process Group): Bridge

This document details the bridge group (P-01 to P-02, P-04 to P-05) of the [[specdojo:kinuya-accounting-cdfd-overview-sample|CDFD overview]].

## 1. Purpose

This document is for agreeing on the internal flow of the bridge group, the handovers from the creation of entries through the reconciliation to the confirmation report for the tax accountant, the revision when an account with no mapping is found, and key exceptions such as duplicate imports and corrections, and for use as input to the BRs, BPSs, BESs, and business acceptance criteria.

## 2. Scope of application

- **Scope**: The bridge group (P-01 to P-02, P-04 to P-05), from the finalization of the daily closing on the last business day of the month to the notification of the monthly confirmation report to the successor tax accountant, and entering and correcting the business day calendar beforehand. A month with 0 entries to include ends normally in P-01 as nothing to import, and does not start P-02 or P-04. If the month has no reconciliation result, the confirmation report for the next month states that there was nothing to import. It includes the business of the shop representative of Kinuya every month from January 2027 onward, and the handovers with sales management, the cloud accounting service, and the successor tax accountant.
- **Out of scope**: The initial account alignment, the January 2027 part of the business day calendar, and the opening balances ([[specdojo:kinuya-accounting-mip-index-sample|Migration Plan]]), entering payments to wholesalers, expenses, cash deposits, and withdrawals for the household (done directly by the shop representative in the cloud accounting service), the closing of sales management and the internal processing of the cloud accounting service, and the definition and transitions of the import statuses (STSD). Common principles such as the division of decisions follow the CDFD overview.

## 3. Process areas

The bridge group inherits the 4 areas of the CDFD overview. The CDFD overview is the authoritative source for area IDs, names, business purposes, main owners, and starting events, and the conceptual data flow for the handovers; this section defines the processes in each area.

### 3.1. Monthly journal file creation (P-01)

| Process ID | Process                       | Business purpose                                                                                                                                                                                              | Main owner                                        | Start condition                                                                                                                                                                                                                                                                    | Completion condition                                                                                                                                                                                                                                                                                                                                                                                                  | Requirement level                                                                                            |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `P-01-01`  | Create new entries            | Turn the sales, sales on credit, purchases, and cash overages and shortages of the closings of the target month, and of the unregistered closings up to the previous month, into entries in the import format | Shop representative (done with the Kinuya system) | The daily closing on the last business day of the month was finalized. For a month with no business days, it starts on the last day of the month. At year-end, it also starts, with the same December as the target month, when the reconciliation result of December was recorded | Every business day of the target month has a finalized closing, the entries not registered yet are all present, and whether there are corrections or duplicate registrations has been determined                                                                                                                                                                                                                      | Required                                                                                                     |
| `P-01-02`  | Create correction entries     | Fix the closings corrected after the import and the closings registered in duplicate, with entries such as reversals                                                                                          | Shop representative (done with the Kinuya system) | There is at least one closing that was corrected or registered in duplicate                                                                                                                                                                                                        | For the closings that fall within the current fiscal year, the fix entries returned by the decision are all present. For an out-of-year correction, the closing date and version are shown without including it in the entries                                                                                                                                                                                        | Conditional. If there is none, it is not started, and the flow proceeds from P-01-01 to P-01-03 with 0 fixes |
| `P-01-03`  | Finalize file                 | The shop representative checks the entry count and totals, and decides on one file to import. If there are no entries to include, the shop representative determines that there are none                      | Shop representative                               | The new entries and the fix entries (either can be 0) were received                                                                                                                                                                                                                | If there is at least one entry, the monthly journal file has an entry count, debit total, and credit total, and the shop representative finalized it. If there are 0 entries, no file is created, and the shop representative determined that there is nothing to import (a normal end). If there is an out-of-year correction, the successor tax accountant was informed of it and the date of informing is recorded | Required                                                                                                     |
| `P-01-04`  | Prepare business day calendar | Make it possible to know, before creating the entries, the days of the target month that need a closing and the last business day                                                                             | Shop representative                               | The month began, or a non-business day changed. Only the January 2027 part, the first one entered, is prepared in the migration plan                                                                                                                                               | All business days and non-business days (regular holidays and temporary closures) of the target month are entered in the business day calendar                                                                                                                                                                                                                                                                        | Required                                                                                                     |

### 3.2. Import reconciliation (P-02)

| Process ID | Process              | Business purpose                                                                 | Main owner          | Start condition                                     | Completion condition                                                                                                                      | Requirement level |
| ---------- | -------------------- | -------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `P-02-01`  | Run import           | Import the finalized file into the cloud accounting service exactly once         | Shop representative | The monthly journal file was finalized              | The shop representative obtained the entry count and totals registered by the cloud accounting service                                    | Required          |
| `P-02-02`  | Reconcile and record | Compare the registered entries with the file, and record the reconciled closings | Shop representative | The registered entry count and totals were obtained | The import log has the reconciliation result, and whether each closing contained is reconciled, a duplicate registration, or unregistered | Required          |

### 3.3. Monthly confirmation report for the tax accountant (P-04)

| Process ID | Process                               | Business purpose                                                                                                                          | Main owner          | Start condition                                                              | Completion condition                                                                                                         | Requirement level |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `P-04-01`  | Reconcile outstanding credit balances | Know each month whether accounts receivable (sales on credit) in the books agrees with the outstanding credit balance in sales management | Shop representative | The monthly import was reconciled                                            | A match, or a mismatch and the difference, has been determined                                                               | Required          |
| `P-04-02`  | Create report and notify              | Let the successor tax accountant confirm the results of each month without opening the books                                              | Shop representative | The result of the reconciliation of outstanding credit balances is available | The monthly confirmation report has been placed, and the date on which the successor tax accountant was notified is recorded | Required          |

### 3.4. Revision of the account mapping table (P-05)

| Process ID | Process        | Business purpose                                                                                                               | Main owner                                                      | Start condition                                                                                          | Completion condition                                                                                                                                                                                       | Requirement level                                                                                                       |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `P-05-01`  | Revise mapping | Make it possible to resume the stopped creation of entries or import with an account confirmed by the successor tax accountant | Shop representative (confirmed by the successor tax accountant) | P-01-01 or P-01-02 found a category or account with no mapping, or P-02-01 found an unregistered account | The mapping, tax category, and confirmation date of the category and account that were found are recorded in the account mapping table, and the cloud accounting service has an account with the same name | Conditional. Started only when one is found; if there is none, it is not started, and P-01 and P-02 proceed as they are |

## 4. Data stores

From “Data stores” in the CDFD overview, this section shows only the rows that the bridge group reads or writes, with the same names and categories. Each row corresponds to the node of the same name in the conceptual data flow.

### 4.1. Master and configuration data

| Data store            | Read/write      | Use in this group                                                                                                                                          |
| --------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business day calendar | Read and update | P-01-04 enters and corrects it for each month, and P-01-01 reads the business days of the target month that need a closing                                 |
| Account mapping table | Read and update | P-01-01 and P-01-02 replace the closing categories with accounts, subaccounts, and tax categories, and P-05-01 corrects the mapping and confirmation dates |

### 4.2. Transaction data

| Data store                  | Read/write      | Use in this group                                                                                                                                                                                        |
| --------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monthly journal file        | Read and update | P-01-03 finalizes it, P-02-01 imports it, and P-02-02 compares the entry count and totals. Imported files are kept unchanged, and P-01-02 reads the original entries to reverse                          |
| Import log                  | Read and update | P-01-01 and P-01-02 read the number of times each entry was registered, P-01-03 records nothing to import and out-of-year corrections, P-02-02 records the reconciliation result, and P-04-02 reads them |
| Monthly confirmation report | Update          | P-04-02 records the report for the target month and the notification date                                                                                                                                |

## 5. Conceptual data flow

### 5.1. Monthly journal file creation (P-01)

```d2
shape: sequence_diagram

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

sales_mgmt: "🏪 Sales management" { class: actor }
calendar_prep: "🗓️ Prepare business day calendar\nP-01-04 (Shop representative)" { class: process_bridge }
new_entries: "🧾 Create new entries\nP-01-01 (Shop representative)" { class: process_bridge }
correction_entries: "↩️ Create correction entries\nP-01-02 (Shop representative)" { class: process_bridge }
file_confirm: "✅ Finalize file\nP-01-03 (Shop representative)" { class: process_bridge }
reconcile: "🔍 Reconcile and record\nP-02-02 (Shop representative)" { class: process_bridge }
calendar: "📅 Business day calendar" { class: store_master }
account_map: "📐 Account mapping table" { class: store_master }
import_log: "📒 Import log" { class: store_transaction }
journal_file: "📄 Monthly journal file" { class: store_transaction }
next_advisor: "🧑‍💼 Successor tax accountant" { class: actor }

calendar_prep -> calendar_prep: "1. ⚡ The month began, or a non-business day changed" { class: event_flow }
calendar_prep -> calendar: "2. Business days and non-business days of the target month" { class: review_flow }
sales_mgmt -> new_entries: "3. Latest daily closing results up to the target month (including previous months)" { class: flow_actor }
sales_mgmt -> new_entries: "4. ⚡ The daily closing on the last business day of the month was finalized" { class: event_flow }
new_entries -> new_entries: "5. ⚡ The last day of a month with no business days came" { class: event_flow }
reconcile -> new_entries: "6. ⚡ The reconciliation result of December was recorded" { class: event_flow }
calendar -> new_entries: "7. Business days of the target month" { class: read_flow }
import_log -> new_entries: "8. Number of times each entry was registered" { class: read_flow }
account_map -> new_entries: "9. Account mapping" { class: read_flow }
new_entries -> correction_entries: "10. Closings with corrections or duplicate registrations, and their latest versions" { class: flow_bridge }
import_log -> correction_entries: "11. Number of times each entry was registered" { class: read_flow }
journal_file -> correction_entries: "12. Original entries to reverse, from imported files" { class: read_flow }
account_map -> correction_entries: "13. Account mapping" { class: read_flow }
correction_entries -> file_confirm: "14. Fix entries and out-of-year corrections" { class: flow_bridge }
new_entries -> file_confirm: "15. New entries (can be 0)" { class: flow_bridge }
file_confirm -> next_advisor: "16. Out-of-year corrections" { class: flow_bridge }
file_confirm -> import_log: "17. Out-of-year corrections and the date of informing, or nothing to import" { class: flow_bridge }
file_confirm -> journal_file: "18. Finalized monthly journal file" { class: flow_bridge }
```

The legend follows “Legend (common to this product)” in the CDFD overview. The line types used are `flow_bridge`, `flow_actor`, `read_flow`, `event_flow`, and `review_flow`, and this diagram leaves the flow of goods out of scope. P-02-02 is a vertical line shared with 5.2, the successor tax accountant is shared with 5.3 and 5.4, and the handover of a category or account with no mapping is drawn in 5.4. 1 to 2 are the preparation of the business day calendar, and creating the entries starts with any one of 4 to 6. 10 to 14 are passed only when there is a correction or a duplicate registration, 16 only when there is an out-of-year correction, 17 only when there is an out-of-year correction or when a month with no reconciliation result ends with nothing to import, and 18 only when there are entries to include. The decision follows [[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]].

### 5.2. Import reconciliation (P-02)

```d2
shape: sequence_diagram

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
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

cloud: "☁️ Cloud accounting service" { class: actor }
file_confirm: "✅ Finalize file\nP-01-03 (Shop representative)" { class: process_bridge }
import_run: "📤 Run import\nP-02-01 (Shop representative)" { class: process_bridge }
reconcile: "🔍 Reconcile and record\nP-02-02 (Shop representative)" { class: process_bridge }
journal_file: "📄 Monthly journal file" { class: store_transaction }
import_log: "📒 Import log" { class: store_transaction }

file_confirm -> import_run: "1. ⚡ The monthly journal file was finalized" { class: event_flow }
journal_file -> import_run: "2. Journal import file" { class: read_flow }
import_run -> cloud: "3. Journal import file" { class: flow_bridge }
cloud -> import_run: "4. Registered entry count and totals" { class: flow_actor }
import_run -> reconcile: "5. Registered entry count and totals" { class: flow_bridge }
journal_file -> reconcile: "6. Entry count and totals of the file, and closings contained" { class: read_flow }
cloud -> reconcile: "7. Descriptions of the registered entries" { class: flow_actor }
reconcile -> import_log: "8. Reconciliation result, and registration results by closing and by entry" { class: flow_bridge }
```

The legend follows “Legend (common to this product)” in the CDFD overview. The line types used are the 4 types of 5.1 other than `review_flow`, and this diagram leaves the flow of goods out of scope. 7 is passed only when the entry count or a total does not match. P-01-03 and the monthly journal file are vertical lines shared with 5.1. The registration processing inside the cloud accounting service is omitted.

### 5.3. Monthly confirmation report for the tax accountant (P-04)

```d2
shape: sequence_diagram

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
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

sales_mgmt: "🏪 Sales management" { class: actor }
cloud: "☁️ Cloud accounting service" { class: actor }
reconcile: "🔍 Reconcile and record\nP-02-02 (Shop representative)" { class: process_bridge }
receivable_check: "⚖️ Reconcile outstanding credit balances\nP-04-01 (Shop representative)" { class: process_bridge }
report: "📨 Create report and notify\nP-04-02 (Shop representative)" { class: process_bridge }
import_log: "📒 Import log" { class: store_transaction }
advisor_report: "📄 Monthly confirmation report" { class: store_transaction }
next_advisor: "🧑‍💼 Successor tax accountant" { class: actor }

reconcile -> receivable_check: "1. ⚡ The monthly import was reconciled" { class: event_flow }
sales_mgmt -> receivable_check: "2. Total outstanding credit balance at month-end" { class: flow_actor }
cloud -> receivable_check: "3. Month-end balance of accounts receivable (sales on credit)" { class: flow_actor }
receivable_check -> report: "4. Reconciliation result of the outstanding credit balances" { class: flow_bridge }
import_log -> report: "5. Reconciliation results, list of corrections, out-of-year corrections, and months with nothing to import" { class: read_flow }
report -> advisor_report: "6. Monthly confirmation report" { class: flow_bridge }
report -> next_advisor: "7. Notification of the confirmation report" { class: flow_bridge }
report -> advisor_report: "8. Notification date" { class: flow_bridge }
```

The legend follows “Legend (common to this product)” in the CDFD overview. The line types used are the 4 types of 5.1 other than `review_flow`, and this diagram leaves the flow of goods out of scope. P-02-02 and the import log are vertical lines shared with 5.2. Even when the outstanding credit balances do not match, the notification follows the same path. The decision follows [[specdojo:kinuya-accounting-br-receivable-check-sample|Reconciliation of Outstanding Credit Balances]].

### 5.4. Revision of the account mapping table (P-05)

```d2
shape: sequence_diagram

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

next_advisor: "🧑‍💼 Successor tax accountant" { class: actor }
new_entries: "🧾 Create new entries\nP-01-01 (Shop representative)" { class: process_bridge }
import_run: "📤 Run import\nP-02-01 (Shop representative)" { class: process_bridge }
map_review: "🔧 Revise mapping\nP-05-01 (Shop representative)" { class: process_bridge }
account_map: "📐 Account mapping table" { class: store_master }
cloud: "☁️ Cloud accounting service" { class: actor }

new_entries -> map_review: "1. Category or account with no mapping" { class: flow_bridge }
new_entries -> map_review: "2. ⚡ A category or account with no mapping was found" { class: event_flow }
import_run -> map_review: "3. Unregistered account" { class: flow_bridge }
import_run -> map_review: "4. ⚡ A category or account with no mapping was found" { class: event_flow }
account_map -> map_review: "5. Current mapping" { class: read_flow }
map_review -> next_advisor: "6. Request to confirm the mapping" { class: flow_bridge }
next_advisor -> map_review: "7. Mapping confirmation result" { class: flow_actor }
map_review -> account_map: "8. Mapping revision and confirmation date" { class: review_flow }
map_review -> cloud: "9. Accounts to add" { class: flow_bridge }
map_review -> new_entries: "10. Corrected mapping" { class: flow_bridge }
map_review -> import_run: "11. Accounts now in place" { class: flow_bridge }
```

The legend follows “Legend (common to this product)” in the CDFD overview. The line types used are the same as in 5.1, and this diagram leaves the flow of goods out of scope. The path that starts from P-01-01 is 1 to 2 and 5 to 10, and the path that starts from P-02-01 is 3 to 9 and 11. When P-01-02 finds one, the flow also starts over from P-01-01, so it is included in the path that starts from P-01-01. P-01-01 and the account mapping table are vertical lines shared with 5.1, and P-02-01 and the cloud accounting service are shared with 5.2.

## 6. Main inputs and outputs of individual processes

### 6.1. Monthly journal file creation (P-01)

Create, from the closing results and the import log, a file of entries that can be imported exactly once.

| Process ID | Process                       | Main inputs                                                                                                                                                                                 | Main outputs                                                                                                                     | Data store                                               |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `P-01-01`  | Create new entries            | Latest daily closing results up to the target month, business days, number of times each entry was registered, account mapping                                                              | New entries, closings with corrections or duplicate registrations and their latest versions, category or account with no mapping | Business day calendar, import log, account mapping table |
| `P-01-02`  | Create correction entries     | Closings with corrections or duplicate registrations and their latest versions, number of times each entry was registered, original entries to reverse from imported files, account mapping | Fix entries, out-of-year corrections, category or account with no mapping                                                        | Import log, monthly journal file, account mapping table  |
| `P-01-03`  | Finalize file                 | New entries, fix entries, out-of-year corrections                                                                                                                                           | Monthly journal file (entry count, debit total, and credit total) or nothing to import, out-of-year corrections                  | Monthly journal file, import log                         |
| `P-01-04`  | Prepare business day calendar | None (the shop representative decides regular holidays and temporary closures)                                                                                                              | Business days and non-business days of the target month                                                                          | Business day calendar                                    |

### 6.2. Import reconciliation (P-02)

Compare the imported result with the file, and determine the registration result of each closing.

| Process ID | Process              | Main inputs                                                                                                                                                     | Main outputs                                                        | Data store                       |
| ---------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------- |
| `P-02-01`  | Run import           | Monthly journal file                                                                                                                                            | Registered entry count and totals, unregistered account             | Monthly journal file             |
| `P-02-02`  | Reconcile and record | Registered entry count and totals, entry count and totals of the file and closings contained, descriptions of the registered entries (when there is a mismatch) | Reconciliation result, registration results by closing and by entry | Monthly journal file, import log |

### 6.3. Monthly confirmation report for the tax accountant (P-04)

For a month that has been reconciled, compare the outstanding credit balances, summarize the results, and notify the successor tax accountant.

| Process ID | Process                               | Main inputs                                                                                                                                                       | Main outputs                                                                            | Data store                              |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------- |
| `P-04-01`  | Reconcile outstanding credit balances | Total outstanding credit balance at month-end, month-end balance of accounts receivable (sales on credit)                                                         | Reconciliation result of the outstanding credit balances                                | None                                    |
| `P-04-02`  | Create report and notify              | Reconciliation result of the outstanding credit balances; reconciliation results, list of corrections, out-of-year corrections, and months with nothing to import | Monthly confirmation report, notification of the confirmation report, notification date | Import log, monthly confirmation report |

### 6.4. Revision of the account mapping table (P-05)

Correct the account that caused the work to stop, and return to where it stopped.

| Process ID | Process        | Main inputs                                                                                             | Main outputs                                                                                                                      | Data store            |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `P-05-01`  | Revise mapping | Category or account with no mapping, unregistered account, current mapping, mapping confirmation result | Request to confirm the mapping, mapping revision and confirmation date, accounts to add, corrected mapping, accounts now in place | Account mapping table |

## 7. References to status transitions

The following table maps each target that has a status to the processes that change the status and the STSD that defines it.

| Target                             | Process that changes the status | Status definition (STSD) |
| ---------------------------------- | ------------------------------- | ------------------------ |
| Import status of a closing         | `P-02-02`                       | `stsd-closing-import`    |
| Status of the monthly journal file | `P-01-03`, `P-02-02`            | `stsd-closing-import`    |

## 8. Key exceptions and delegation outside the group

### 8.1. Key exceptions

| Exception ID | Target process       | Detection condition                                                                                                                                                                                                                                                                                                                                           | Stopping range                                                                                                 | Handling in this group                                                                                                                                                                                                                                                                                                                                                                                    | Condition to continue or resume                                                                                                                                                                                                                                                                                       |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E-01-01`    | `P-01-01`, `P-01-02` | There is no business day calendar for the target month, a business day has no finalized closing, there is a month or file whose reconciliation is not finished, there is a closing that cannot be used (a missing field, an amount out of range, or a version older than the registered version), or an original entry to reverse is not in the imported file | P-01-01 to P-01-03 and the finalization of the file                                                            | Do not create a file. The shop representative finalizes or corrects the closing in sales management. If there is no calendar or the shop was closed that day, enter or correct the business day calendar (P-01-04). If a reconciliation remains, finish it (P-02-02). If an original entry is missing, compare with the entries registered in the cloud accounting service, and correct the imported file | When the cause is fixed, start over from P-01-01                                                                                                                                                                                                                                                                      |
| `E-01-02`    | `P-01-01`, `P-01-02` | A closing category or account, or its tax category, is not in the account mapping table                                                                                                                                                                                                                                                                       | P-01-01 to P-01-03 and the finalization of the file                                                            | Do not create a file, and pass the category or account with no mapping to P-05-01                                                                                                                                                                                                                                                                                                                         | When P-05-01 is completed, start over from P-01-01                                                                                                                                                                                                                                                                    |
| `E-01-03`    | `P-01-02`            | The date of a closing with outstanding fixes does not fall within the current fiscal year of the import destination                                                                                                                                                                                                                                           | Only the set of fixes for that closing (reversals and corrected entries)                                       | Create none of the entries of that closing, and do not include them in the file. The shop representative informs the successor tax accountant of the correction                                                                                                                                                                                                                                           | The flow may proceed to P-01-03 with the other entries                                                                                                                                                                                                                                                                |
| `E-02-01`    | `P-02-01`            | The cloud accounting service asked to add an unregistered account or convert it                                                                                                                                                                                                                                                                               | The import and P-02-02                                                                                         | Cancel the import without choosing either to add or to convert, and pass the unregistered account to P-05-01                                                                                                                                                                                                                                                                                              | When P-05-01 is completed, start over from P-02-01 with the same file. When an account name or tax category in the mapping table was changed, recreate the file from P-01-01                                                                                                                                          |
| `E-02-02`    | `P-02-02`            | The registered entry count or a total does not match the file                                                                                                                                                                                                                                                                                                 | The occurrence of the reconciliation event, and P-04. For December, also stop the switching of the fiscal year | Record the mismatch in the import log, check the registration of each closing, and mark only the registered closings as reconciled                                                                                                                                                                                                                                                                        | Fix January to November with the file for the next month. Fix December, before switching the fiscal year, with a fix file whose target month is the same December. When the fix file matches, regard the difference as resolved; for December, switch the fiscal year after the decision results in nothing to import |
| `E-02-03`    | `P-02-01`            | The import failed partway, and the registered entry count and totals cannot be obtained                                                                                                                                                                                                                                                                       | The completion of P-02-01, and P-02-02                                                                         | Before importing again, the shop representative checks in the cloud accounting service whether the entries of this file were registered                                                                                                                                                                                                                                                                   | If 0 entries are registered, start over from P-02-01 with the same file. If even one entry is registered, do not import again; read the entry count and totals and proceed to P-02-02                                                                                                                                 |
| `E-04-01`    | `P-04-01`            | The opening balance of accounts receivable (sales on credit) has not been entered                                                                                                                                                                                                                                                                             | P-04-01 and P-04-02                                                                                            | Do not create a confirmation report                                                                                                                                                                                                                                                                                                                                                                       | When accounts receivable is entered in step 3 of [[specdojo:kinuya-accounting-dmd-opening-balance-sample\|Data Migration Design]], start over from P-04-01                                                                                                                                                            |
| `E-05-01`    | `P-05-01`            | The confirmation by the successor tax accountant is not obtained by the 5th of the month following the target month                                                                                                                                                                                                                                           | The resumption of the stopped P-01-01 or P-02-01                                                               | Do not resume with an unconfirmed mapping. The shop representative asks the successor tax accountant again, and reports that the reconciliation is not expected to be done by the 10th of the following month                                                                                                                                                                                             | When the confirmation date is entered, complete P-05-01 and resume from where it stopped                                                                                                                                                                                                                              |

### 8.2. Delegation outside the group

The bridge is the only process group in the CDFD overview, so there are no matters to delegate.

## 9. Unresolved matters

| Open question                                                                                                                                                                                                                                                                                                                  | Areas, processes, exceptions, and delegation affected |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| _UNDECIDED_: Creation of the STSD for the import statuses (`stsd-closing-import`). _ASSUMPTION_: Until then, the status of a closing is distinguished by three: reconciled, duplicate registration, and unregistered (missing fact M-01 of the [[specdojo:kinuya-accounting-prj-fact-ledger-sample\|Fact Ledger]], `PJR-KA02`) | `P-01-03`, `P-02-02`                                  |
