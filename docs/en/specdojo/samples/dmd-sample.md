---
specdojo:
  id: specdojo:dmd-sample
  type: data
  status: draft
  rulebook: specdojo:dmd-rulebook
  translated_from:
    locale: ja
    source_hash: dc4f47483492e15cb967e942076fc24a3bdb2afa1e41f64c83f07ab82c85974e
    date: "2026-12-28"
---

# Data Migration Design: Customer Ledger and Outstanding Credit Balances

## 1. Overview (credit-data)

The customer field and credit field of the regular customer notebook are copied into the copying sheet, and imported into the customer ledger and outstanding credit balances of the sales management system. The purpose is to move the outstanding credit balances without missing any, and to let anyone other than the shop representative check a balance immediately while shopkeeping.

The premises are the parallel migration in `mip-index`, and the success condition “Match of outstanding credit balances (discrepancy of 0 yen per customer and in total)” in the same document. In the parallel migration, the shop closes temporarily on the morning of the switch date for the import, and the authoritative source is switched after one week of parallel recording.

## 2. Target data details (tables / period / extraction conditions / estimated counts)

The following table shows the correspondence between the fields of the notebook, which is the migration source, and the range to import and the expected counts. The migration source is paper and has no change date and time, so, following the common policy in `dmd-index`, all targets are full.

| Target                                     | Period / extraction conditions                                                                                     | Method (full / incremental) | Increment basis (column / key / reference time) | Estimated count                                                                                                              | Notes                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | --------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Regular customer notebook (customer field) | All customers without a strikethrough, and customers with a strikethrough whose balance is not 0 yen               | Full                        | - (paper, so no field can serve as a basis)     | About 60 (estimated from 6 pages of the regular customer notebook × entry fields for 10 people per page)                     | The name, contact, and credit limit are copied                            |
| Regular customer notebook (credit field)   | The balances of those customers above whose balance is not 0 yen at closing time on the day before the switch date | Full                        | - (same as above)                               | About 25 (the number of customers with a balance, estimated from the entries of credit settlements in the most recent month) | Only the balances are moved; the line items of credit sales are not moved |

- The balances are closed after the shop closes on the day before the switch date, at the same point in time as the final stocktaking. The next morning is a temporary closure, so no credit sales or settlements occur between the closing of the balances and the import.

## 3. Data mapping

The following table shows the correspondence between the fields of the notebook and the fields of the ledgers at the migration destination, and the handling of the keys and the loading order. There are two migration destinations, the “customer ledger” and the “outstanding credit balance”; the row of one person in the notebook splits into one record in the customer ledger and, if there is a balance, one record in the outstanding credit balance (one-to-many).

| Old data                                         | New data                           | Conversion / additional information                                                                                                                                                                                                          |
| ------------------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry order in the customer field (page and row) | Customer ledger.Customer number    | Renumbered. The notebook has no numbers, so numbers are assigned from `C001` in the order of pages and rows. New registrations after the migration are numbered from the number after the largest imported one, to prevent duplicate numbers |
| Name in the customer field                       | Customer ledger.Name               | The unification of character types in the conversion rules is applied                                                                                                                                                                        |
| Contact in the customer field                    | Customer ledger.Contact            | Only the telephone number is moved. How the number is written follows the conversion rules                                                                                                                                                   |
| Credit limit in the customer field               | Customer ledger.Credit limit       | An integer in yen, including tax. An entry of “no limit” becomes not set                                                                                                                                                                     |
| Balance in the last row of the credit field      | Outstanding credit balance.Balance | Linked to the customer ledger by the customer number. Loaded after the customer ledger is loaded (for referential integrity)                                                                                                                 |
| Import round of the copying sheet                | Both ledgers.Import source         | `run_id` is added (following the `run_id` conventions in `dmd-index`)                                                                                                                                                                        |

## 4. Conversion rules

The basis of the conversion is “Conversion” in the common policy of `dmd-index`, and the entry examples in the customer sheet of the copying sheet. The values are aligned at the time of copying, and are not converted at the import.

- Name: Align it to full-width characters, and put one full-width space between the family name and the given name.
- Contact: Make the telephone number half-width digits only, and remove hyphens and parentheses. For an entry other than a telephone number (such as “contact the mother”), leave the original wording in the notes field, and leave the contact empty.
- Amount: Make the credit limit and the balance integers in yen, including tax. “Up to 500 yen” and “5 hundred” in the notebook become 500, and “no limit” becomes not set.
- Balance: Move the balance in the last row of the credit field. When the last row has the settlement mark “Settled” and no balance is entered, make it 0 yen.
- For a row in which the original wording and the value in the copying sheet differ, leave the original wording and the page and row of the notebook in the notes field.

## 5. Exclusion rules

The following table shows the records that are not copied, the reasons, and the impact on the business. The exclusion is assessed by the entries at the time the notebook is copied, and no exclusion by the number of years elapsed is set.

| Exclusion condition                                                                            | Reason                                                                                                         | Impact on the business                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Customers with a strikethrough in the customer field whose outstanding credit balance is 0 yen | The shop representative has drawn a line through customers who no longer come, and there is no balance to bill | No impact on sales or sales on credit. If the customer comes again, the customer is newly registered in the customer ledger, and the past records are looked up in the regular customer notebook |
| Line items of the credit field (the rows of daily credit sales and settlements)                | Only the balance is used for billing after the migration (out of scope in `mip-index`)                         | No impact on checking outstanding credit balances. Inquiries about line items are answered with the regular customer notebook stored on the in-shop ledger storage shelf                         |

- A customer with a strikethrough whose balance is not 0 yen is not excluded, and “Strikethrough” is left in the notes field. This is because, if the customer were excluded, the balance could no longer be billed after the migration.
- For an excluded row, the page and row and the reason for exclusion are recorded in the exclusion field of the copying sheet.

## 6. Migration procedure (manual / batch / tool)

The following table shows the order and the inputs and outputs from copying to the comparison. Steps 1 and 2 are done in advance in the preparation phase of `mip-index`, and only steps 3 to 5 are done on the morning of the switch date.

| Step | Content          | Input                                                       | Output                                                   | Unit of execution (job / command)                                                | Notes                                                                                                                        |
| ---- | ---------------- | ----------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1    | Copying          | Regular customer notebook (customer field and credit field) | Copying sheet (customer sheet)                           | Manual (entered in a spreadsheet on the shop tablet)                             | The outstanding credit balance field is overwritten with the value of the last row after the shop closes on the previous day |
| 2    | Read-aloud check | Copying sheet, regular customer notebook                    | Copying sheet after the read-aloud check                 | Manual (two people, including the peer reviewer, read out and check all records) | Only the balance field is checked by reading aloud once more after the shop closes on the previous day                       |
| 3    | Export           | Copying sheet                                               | Import file (CSV, saved in `migration/<run_id>/`)        | Tool (CSV export of the spreadsheet)                                             | It is not taken outside the shop tablet                                                                                      |
| 4    | Import           | Import file                                                 | Customer ledger, outstanding credit balances, import log | Tool (“Import customers” screen of the sales management system)                  | The outstanding credit balances are imported after the customer ledger. The import is started after entering `run_id`        |
| 5    | Comparison       | Import log, balance list, regular customer notebook         | Comparison sheet (counts, samples, and key values)       | Manual (the balance list is printed and compared with the original notebook)     | Done according to the table of the verification method                                                                       |

## 7. Performance / time estimates

The following table shows the estimate of the time required for each step and the premises of the calculation. The counts are the estimated counts in the target data details (60 customers and 25 balances), and the times are measured again in the migration rehearsal.

| Step                                                   | Premises of the calculation                                   | Estimate    | When it is done                                         |
| ------------------------------------------------------ | ------------------------------------------------------------- | ----------- | ------------------------------------------------------- |
| 1. Copying                                             | 60 customers × 2 minutes each                                 | 120 minutes | Preparation phase                                       |
| 2. Read-aloud check                                    | 60 customers × 1 minute each                                  | 60 minutes  | Preparation phase                                       |
| 1 and 2. Overwriting the balances and read-aloud check | 25 balances × 1 minute each                                   | 25 minutes  | After the shop closes on the day before the switch date |
| 3 and 4. Export and import                             | Operating the screen and waiting for the import to complete   | 10 minutes  | Morning of the switch date                              |
| 5. Comparison                                          | 60 customers × 30 seconds each, and 5 minutes for aggregation | 35 minutes  | Morning of the switch date                              |

- The total of steps 3 to 5, done on the morning of the switch date, is 45 minutes, and it becomes 90 minutes if the import is redone once.
- Target time: Finish within the temporary closure on the morning of the switch date (the success condition “Business downtime” in `mip-index`), together with the import and comparison of the product ledger and the current inventory, and the operation check.
- _UNDECIDED_: The start time of the temporary closure, and the time within it to allot to this target. Unless the start time is decided, it cannot be judged whether the work, including redoing the import, will be finished by noon. The shop representative decides after looking at the results of the migration rehearsal.
- Risk: If discrepancies are found in the comparison and the import is redone repeatedly, the work will not be finished by the opening at noon.
- Measure: Move the copying and the read-aloud check forward to the preparation phase, and do the read-aloud check of only the balances after the shop closes on the day before the switch date. As in `mip-index`, the import may be redone at most once in the morning; if it still does not match, the migration is postponed and the shop operates with the notebooks only.

## 8. Logs / re-executability

The following table shows the record of the import and the handling of redoing it. The method follows the common policy (full replacement) in `dmd-index`, and only the values for this target are written.

| Item                             | Policy                                                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identification key               | `run_id` (e.g. `DMD-20261207-credit-01`)                                                                                                                                     |
| Where logs are saved             | `migration/<run_id>/` on the shop tablet. `run_id` is also written on the paper record sheet of the migration work                                                           |
| Method of idempotency            | Full replacement. At each import, the customer ledger and the outstanding credit balances are emptied, and then all rows of the import file are loaded                       |
| Whether re-execution is possible | The import can be redone with another `run_id` (advancing `NN` by one). It is not possible after the opening at noon on the switch date, because the ledgers are not emptied |
| Invalidation of data             | Because of the full replacement, the records of the previous import do not remain. The import file and log of a failed round are left in `migration/<run_id>/`               |

## 9. Verification method (count comparison / sample comparison / key values)

The following table shows the comparisons of the import results with the original notebook, and the pass criteria. If all rows meet the criteria, the import of that round passes. Pass or fail follows the division of judgment in `dmd-index`: the developer (DEV) decides the count comparison, and the shop representative (PO) decides the sample comparison and the key value comparison, by looking at the comparison sheet.

| Type of verification | Verification item                                                                        | Method                                                                                                                   | Pass criterion (difference of 0 / tolerance ε)                                                                                                                                   | Evidence                |
| -------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Count comparison     | Number of records in the customer ledger                                                 | Compare the number of rows in the copying sheet (excluding the exclusion field) with the number loaded in the import log | Difference of 0 records (if even one is missing, the person shopkeeping can no longer find that customer)                                                                        | `<run_id>-check-count`  |
| Count comparison     | Number of outstanding credit balances                                                    | Compare the number of rows in the copying sheet whose balance is not 0 yen with the number loaded                        | Difference of 0 records (the balance of a missing customer can no longer be billed)                                                                                              | `<run_id>-check-count`  |
| Sample comparison    | On each page of the regular customer notebook, the one customer with the largest balance | Compare the entries in the original notebook with all the fields that appear on the customer screen                      | Difference of 0. Only differences between full-width and half-width characters and in the long vowel mark in names are not counted as differences (the tolerance in `dmd-index`) | `<run_id>-check-sample` |
| Key value comparison | The balance of each customer, and the total balance of all customers                     | Compare all records of the printed balance list with the last row of the credit field in the original notebook           | Discrepancy of 0 yen (the balance is the amount due itself, and even a difference of 1 yen affects the trust of regular customers)                                               | `<run_id>-check-value`  |

- The comparison sheets are stored according to the rules for evidence in `dmd-index`. The procedure for the comparison and the way of taking evidence are defined in `mtp-index`.

## 10. Related documents

- `dmd-index`: Entry point of the data migration design (common policy, `run_id` conventions, and common verification policy and tolerances)
- `mip-index`: Migration plan (the method of the parallel migration, the business downtime, and the success conditions for outstanding credit balances and who judges them)
- `mtp-index`: Migration test plan (migration rehearsal plan: measurement of the work time, and how to check the comparison)
- `cop-index`, `cop-cutover-day`: Cutover plan (the decision points of the switch date, and the work procedure of the morning)
