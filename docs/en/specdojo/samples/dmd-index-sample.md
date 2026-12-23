---
specdojo:
  id: specdojo:dmd-index-sample
  type: data
  status: draft
  rulebook: specdojo:dmd-index-rulebook
  translated_from:
    locale: ja
    source_hash: f690862baa9b7656982d00cca249c2c290dc67f3b0341b0e3e1b2d28f7983a69
    date: "2026-12-24"
---

# Data Migration Design (Overall Structure): Kinuya Candy Shop Sales Management System

## 1. Overview (index)

The records in the product notebook and the regular customer notebook are copied into the copying sheet, and imported into the sales management system on the shop tablet. This document defines a procedure that gives the same result even when the import is redone, and a method of comparison that shows a match with the original notebooks. The scope is the product ledger, the current inventory, and the customer ledger and outstanding credit balances, which `mip-index` made migration targets. The details of how to copy and import each target are placed in the data migration design (DMD) of each target, `dmd-<term>`.

## 2. Common policy (extraction / conversion / exclusion / idempotency / logs)

- Extraction method: All targets are full. This is because the migration sources are paper notebooks without a change date and time, and no field can serve as the basis for increments. From the final stocktaking to the import, the shop is temporarily closed and there are no sales, so there is no need to import differences either.
- Conversion: At the time of copying into the copying sheet, amounts are aligned to integers in yen including tax, and inventory quantities to integers in pieces. For a row in which the wording in the notebook and the value in the copying sheet differ, the original wording is left in the notes field.
- Exclusion: Products with a strikethrough in the notebook (products no longer sold), and customers with a strikethrough whose outstanding credit balance is 0 yen, are not copied. So as not to miss any balance, a customer whose balance is not 0 yen is moved even with a strikethrough. For an excluded row, the page of the original notebook and the reason for exclusion are recorded in the exclusion field of the copying sheet.
- Idempotency: At each import, the target ledger is emptied, and then all rows of the copying sheet are loaded (full replacement). The same copying sheet always gives the same ledger, and the records of the previous import do not remain. The import may be redone only before the opening at noon on the switch date, and the ledgers are not emptied after the opening.
- Logs: For each import and comparison, the following are recorded: `run_id`, the start and end date and time, the target, the stage (import / comparison), the number of rows in the copying sheet, the number of records loaded, the number of errors and their rows, and the name of the role that did the work.

## 3. `run_id` conventions (naming / numbering / recording / how to refer)

A `run_id` is numbered for each single import, and links the logs, loaded data, and comparison sheets of that round with the same value.

| Item            | Rule                                                                                                                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naming          | `DMD-YYYYMMDD-<term>-NN`. `<term>` is the short code of the target (`item` for the product ledger, `stock` for the current inventory, and `credit` for the customer ledger and outstanding credit balances) |
| Numbering       | `NN` is 2 digits starting from 01, and is advanced by one for each import of the same target on the same day (e.g. the product ledger imported again is `DMD-20261207-item-02`)                             |
| Where to record | The logs and comparison sheets are placed in the migration work folder `migration/<run_id>/` on the shop tablet, and `run_id` is also written on the paper record sheet of the migration work               |
| How to refer    | `run_id` is added to the import source field of each imported record, and the same `run_id` is also written in the filename of the comparison sheet and in the heading of the paper comparison sheet        |

- The migration rehearsal is numbered with the same conventions. The date part distinguishes the rehearsal from the import on the switch date.

## 4. Common verification policy (types / criteria / evidence / storage)

In the sample comparison, only differences between full-width and half-width characters and differences in the long vowel mark, in product names and customer names, are tolerated. Both names are used only for display on the screen and for search, and the records of sales, inventory, and outstanding credit balances are linked by product number and customer number, so these differences do not affect sales amounts, inventory quantities, or balances. No tolerance is set for amounts, quantities, and outstanding credit balances.

At each import, all three of the following types of comparison are done, and if even one does not meet its criterion, the import of that round fails.

| Type                 | What is compared                                                                                                                                                                                             | Pass criterion                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Count comparison     | The number of rows in the copying sheet (excluding the exclusion field), and the numbers of products and customers after the import                                                                          | Difference of 0 records                                                                                                                         |
| Sample comparison    | A record chosen from each page of the original notebook, one row per page, and all the fields of the same record that appear on the screen of the system                                                     | Difference of 0. However, variations in the notation of product names and customer names are within the tolerance and are not counted           |
| Key value comparison | The outstanding credit balances in the original notebook (per customer and in total) and the balance list after the import; the entry sheet of the final stocktaking and the inventory list after the import | Discrepancy of 0 yen in both the balance of each customer and the total, and discrepancy of 0 pieces in the inventory quantity for all products |

- Judging pass or fail: The person who judges the success conditions in `mip-index` decides by looking at the comparison sheet. The developer (DEV) judges the count comparison, and the shop representative (PO) judges the sample comparison and the key value comparison.
- Evidence: The comparison sheets are stored in `migration/<run_id>/` with the name `<run_id>-check-<type>` (the type is `count`, `sample`, or `value`). The paper comparison sheets that the peer reviewer checked by reading aloud are put away in the order of `run_id` in the locked drawer of the in-shop ledger storage shelf.
- _UNDECIDED_: Whether to keep a copy of the migration work folder outside the tablet. Because it contains the names and contacts of customers, the shop representative decides whether a copy is needed and where to put it.
- _UNDECIDED_: The retention period of the comparison sheets and the old notebooks. The retention period of the old notebooks is a value that `mip-index` left to this document. The shop representative decides the period needed to be ready for inquiries about outstanding credit balances.

## 5. List of targets (scope / out of scope / owner / corresponding documents)

The targets and what is out of scope are taken from the “Data” and “Out of scope” rows in the list of migration targets in `mip-index`.

| Category     | Target (logical name)                           | Old → new                                                                     | Policy (full / incremental) | Owner | Corresponding DMD | Correspondence with `mip-index` and reason for exclusion                                                                  |
| ------------ | ----------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------- | ----- | ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Data         | Product ledger                                  | Product notebook → product ledger                                             | Full                        | DEV   | `dmd-item-data`   | Receives “Product ledger” in Data                                                                                         |
| Data         | Current inventory                               | Entry sheet of the final stocktaking → inventory                              | Full                        | DEV   | `dmd-stock-data`  | Receives “Current inventory” in Data. The history of receipts and issues is not moved                                     |
| Data         | Customer ledger and outstanding credit balances | Regular customer notebook (customer field and credit field) → customer ledger | Full                        | DEV   | `dmd-credit-data` | Receives “Customer ledger and outstanding credit balances” in Data. Only the balance of each customer is moved            |
| Out of scope | Past sales notebooks                            | Sales notebook → -                                                            | -                           | -     | -                 | Stored on paper as is, and looked up when there is an inquiry                                                             |
| Out of scope | Purchase notebook                               | Purchase notebook → -                                                         | -                           | -     | -                 | Integration with suppliers is out of scope of the initial release, and the migration destination has nowhere to record it |
| Out of scope | Line items of credit sales                      | Regular customer notebook (line items of the credit field) → -                | -                           | -     | -                 | Only the balance is used for billing after the migration. The line items are looked up in the notebook                    |

## 6. Related documents (required)

- `dmd-item-data`: How to copy and import the product ledger
- `dmd-stock-data`: Import from the entry sheet of the final stocktaking into the inventory
- `dmd-credit-data`: How to copy and import the customer ledger and outstanding credit balances
- `mip-index`: Migration plan (migration targets, success conditions and who judges them, and business downtime)
- `mtp-index`: Migration test plan (migration rehearsal plan: measurement of the work time, and how to check pass or fail of the comparison)
