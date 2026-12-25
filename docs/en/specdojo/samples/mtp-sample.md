---
specdojo:
  id: specdojo:mtp-sample
  type: test
  status: draft
  rulebook: specdojo:mtp-rulebook
  based_on:
    - specdojo:mip-index-sample
    - specdojo:dmd-index-sample
    - specdojo:dmd-sample
  translated_from:
    locale: ja
    source_hash: 70e79b4479b3a1f8971a8c76159f371e9df5bf96b38f0433cdebcad08505141c
    date: "2026-12-25"
---

# Migration Test Plan (Migration Rehearsal Plan): Kinuya Candy Shop Sales Management System

## 1. Overview (index)

The migration (`mip-index`) imports into the shop tablet the copying sheet into which the product notebook and the regular customer notebook were copied; it is rehearsed twice before the switchover day. Three points are checked: that the import, comparison, and operation check fit within the temporary closure on the morning of the switchover day; that the outstanding credit balances, counts, and inventory quantities match the original notebooks; and that cash sales and credit sales can be recorded on the device after the migration. If an outstanding credit balance is wrong, regular customers are billed incorrectly and trust is lost, and if an inventory quantity is off, replenishment decisions go wrong and cause stockouts, so discrepancies are eliminated before production.

- What the target includes: The import and comparison of the product ledger, the current inventory, and the customer ledger and outstanding credit balances; the operation check after the import; and the time required for them.
- What the target does not include: How to count in the final stocktaking; the one week of parallel recording and the switch of the authoritative source (checked in `otp-index`); and the past sales notebooks, purchase notebooks, and line items of credit sales, which are not migrated.

## 2. Number of rehearsals and schedule

The switchover day is set provisionally before the 1st round, and PO looks at the results of the 2nd round and, by one week before the switchover day, when the notice of the temporary closure is posted, either confirms it or postpones it (GO/NO-GO decision process). The planned dates are shown relative to the provisional switchover day.

| Round                            | Planned date                                                                   | Purpose                                                                                                                                                     | Completion condition                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1st                              | 21 days before the switchover day (morning of a regular closing day)           | Carry out everything from the import of the 3 targets to the operation check in one run, and find missing steps and measure the time required for each step | All steps were carried out to the end, and the time required and the discrepancies of each step were written in the result report (regardless of pass or fail) |
| 2nd                              | 14 days before the switchover day (morning of a regular closing day)           | Reflect the corrective action from the 1st round, and carry it out in the same order and with the same timing as on the morning of the switchover day       | All items of the pass/fail criteria passed, and the GO/NO-GO proposal was written in the result report                                                         |
| Additional (only when necessary) | By after the close of business 8 days before the switchover day (once at most) | For the items that failed in the 2nd round, correct the causes and then rerun the whole flow with the same procedure as the 2nd round                       | All items of the pass/fail criteria passed                                                                                                                     |

- _ASSUMPTION_: There is one regular closing day a week, and the 1st and 2nd rounds are carried out on its morning. This is because the device can be used at a time when there are no visitors.
- _UNDECIDED_: The provisional switchover day and the day of the week of the regular closing day. Because the planned date of the 1st round cannot be decided without them, the shop representative decides them before the preparation phase starts.

## 3. Test environment / data preparation

The rehearsal is carried out on the same device as production, but nothing is written to the production ledgers.

| Item                                   | Content                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment                            | One shop tablet and the sales management system. The import destination is a storage area for the rehearsal, separate from the production ledgers                                                                                                                               |
| Prerequisite settings                  | The migration work folder `migration/<run_id>/` can be created, the balance list and the inventory list can be printed, and the screen lock of the device is enabled                                                                                                            |
| Data set ID                            | `MTP-DS-R1`: a copy of the copying sheet after the read-aloud check in the preparation phase. `MTP-DS-R2`: a copy that reflects the corrective action from the 1st round (the additional round uses the same ID, and the corrected rows are noted in the notes field)           |
| What the inventory is compared against | An inventory entry sheet for practice, made from the entries in the product notebook after the close of business on the previous day. No stocktaking is done for the rehearsal                                                                                                  |
| `run_id`                               | Follows the conventions of `dmd-index` (`DMD-YYYYMMDD-<term>-NN`). The date part distinguishes the rehearsal from production                                                                                                                                                    |
| Initialization                         | At the start of each round, the product ledger, inventory, customer ledger, and outstanding credit balances in the storage area for the rehearsal are emptied (full replacement)                                                                                                |
| Cleanup                                | At the end of each round, the ledgers in the storage area for the rehearsal are emptied. The import files, logs, and comparison sheets are left in `migration/<run_id>/`, and the paper comparison sheets are put away in the locked drawer of the in-shop ledger storage shelf |
| Owner of the data preparation          | DEV. The procedure follows the common policy of `dmd-index` and the migration procedure in the `dmd-<term>` of each target (`dmd-credit-data` for the customer ledger and outstanding credit balances)                                                                          |

- _ASSUMPTION_: The sales management system has a storage area for the rehearsal, separate from the production ledgers. If it does not, a step to confirm that the production ledgers were emptied is added to the cleanup of each round.

## 4. Verification viewpoints (counts / differences / business scenarios)

At each import, all the viewpoints in the following table are checked, and a row that does not meet its expected value is written in the result report as a discrepancy. The tolerances are the same values as in the common verification policy of `dmd-index`.

| Viewpoint                                                          | Method                                                                                                                                                                                                                                                 | Expected value                                                                                                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Count comparison (product ledger, customer ledger)                 | Compare, for each target, the number of rows in the copying sheet (excluding the exclusion field) with the number of records loaded in the import log                                                                                                  | Difference of 0 records                                                                                                                                                                                     |
| Count comparison (outstanding credit balances)                     | Compare the number of rows in the copying sheet whose balance is not 0 yen with the number of outstanding credit balances loaded                                                                                                                       | Difference of 0 records                                                                                                                                                                                     |
| Detection of differences (samples)                                 | Choose one row from each page of the original notebooks, and compare it with all the fields of the same record that appear on the screen                                                                                                               | Difference of 0. Only differences between full-width and half-width characters and in the long vowel mark, in product names and customer names, are not counted as differences                              |
| Detection of differences (key values: outstanding credit balances) | Compare the printed balance list with the last row of the credit field in the original notebook, for all customers                                                                                                                                     | Discrepancy of 0 yen in both the balance of each customer and the total                                                                                                                                     |
| Detection of differences (key values: inventory quantities)        | Compare the printed inventory list with the inventory entry sheet for practice, for all products                                                                                                                                                       | Discrepancy of 0 pieces for all products                                                                                                                                                                    |
| Business scenario (cash sale → cancellation)                       | The shop representative sells one imported product for cash, checks the sales record, and then cancels it                                                                                                                                              | One sales record is created, and after the cancellation the inventory quantity returns to the number before the sale                                                                                        |
| Business scenario (credit sale → balance check → cancellation)     | The family user representative records a credit sale of 100 yen for one customer who has a balance, and searches for the customer to display the balance. The family user representative then cancels that credit sale, and displays the balance again | The balance is 100 yen more than the value at the import, and returns to the value at the import after the cancellation. The time from the customer search to the display of the balance is within 1 minute |
| Time required                                                      | For each step (export, import, comparison, operation check), write the start and end times on the record sheet of the migration work, and also record separately the time for redoing the import                                                       | The measured time of each step remains, and can be compared with the time required in the pass/fail criteria                                                                                                |

## 5. Pass/fail criteria

The results of each round are judged with the following table, and a round in which all items passed is a pass.

| Item                                           | Criterion                                                                                                                                                                                                                 | Judged by |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Time required                                  | The total for the export, import, and comparison of the 3 targets and the operation check, plus the time to redo the import once, is within 150 minutes (the start of the temporary closure is provisionally set at 9:00) | PO        |
| Discrepancy in the counts                      | 0 records in each of the product ledger, the customer ledger, and the outstanding credit balances                                                                                                                         | DEV       |
| Differences in the samples                     | 0, excluding the tolerance (variations in notation)                                                                                                                                                                       | PO        |
| Discrepancy in the outstanding credit balances | 0 yen in both the balance of each customer and the total                                                                                                                                                                  | PO        |
| Discrepancy in the inventory quantities        | 0 pieces for all products                                                                                                                                                                                                 | PO        |
| Business scenarios                             | Both cash sale → cancellation and credit sale → balance check → cancellation are as their expected values                                                                                                                 | PO        |
| Serious failures                               | 0. This means any of the following: the import stops partway and leaves only part of the ledgers, something is written to the production ledgers, or a sale or a sale on credit cannot be recorded                        | PO        |

- Who judges is aligned with the success conditions of `mip-index` and the division of judgment in `dmd-index`: DEV judges the counts, and PO judges the rest.
- _UNDECIDED_: The start time of the temporary closure. The criterion for the time required is provisionally set at the 150 minutes from the 9:00 start in `cop-index` to the deadline for the operation check (T+2:30). The shop representative looks at the times measured in the 1st round and decides the start time before the 2nd round, and the criterion is corrected to the number of minutes from the decided time to 11:30.

## 6. Handling of discrepancies (accept / correct / rerun)

Discrepancies are handled in the following categories, and the person who judges copies them to the management records by the result report of that round.

| Category                                                                                                            | Handling                                                                                                                                                                                                             | Judged by | Copying to the management records                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Within the tolerance (variations in the notation of product names and customer names)                               | Recorded in the comparison sheet and treated as a pass. When it is corrected, the correction is reflected in the data set of the next round                                                                          | QE        | Not copied                                                                                                                         |
| Over the tolerance (differences in the counts, balances, inventory, or samples, or an overrun of the time required) | The cause (a copying error, an exclusion error, or a missing step) is identified, the copying sheet or the procedure is corrected, and the import is redone once at most within the same round with another `run_id` | QE        | The discrepancy and its cause to an `issue` item in the project register, and the decision to redo the import to a `decision` item |
| Serious failure                                                                                                     | That round is stopped. DEV isolates the cause, and the next round is not started until it is fixed                                                                                                                   | PO        | The failure to an `issue` item in the project register, and the decision to stop to a `decision` item                              |
| Discrepancy whose cause was still unresolved when the round ended                                                   | The cause and how to correct it are decided before the next round starts. If they cannot be decided, the next round is postponed                                                                                     | QE        | The `issue` item in the project register is kept open                                                                              |

- Upper limit of reruns: The additional round after the 2nd round is carried out once at most, and its deadline is after the close of business 8 days before the switchover day. PO decides whether to carry out the additional round, and copies the decision to a `decision` item in the project register. When the upper limit is exceeded, it is NO-GO, and no further round is added.

## 7. Result report format

The results are written with the following items for each round, and are reported in the result report of each round (`MTP-R<n>-report`), placed in `migration/rehearsal/` on the shop tablet. They are not added to this document.

| Item                  | What to write                                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Round, date, and time | Which round it is, the start and end dates and times, the data set ID used, and the `run_id` of each target                                           |
| Results               | Pass or fail of each item of the pass/fail criteria and who judged it, and pass or fail of the round                                                  |
| Discrepancies         | The target, content, category, cause, and handling of each discrepancy, and the ID of the `issue` item in the project register to which it was copied |
| Time required         | The measured time of each step and its difference from the estimate in `dmd-*`, and whether the import was redone and the time for it                 |
| Evidence              | The comparison sheets (`<run_id>-check-count`, `<run_id>-check-sample`, and `<run_id>-check-value`) and the record of the operation check             |
| GO/NO-GO proposal     | Which of GO, conditional GO, and NO-GO is proposed, and the reason                                                                                    |
| Unresolved matters    | The open question, and its impact on confirming the switchover day and on the procedure of the day                                                    |

## 8. GO/NO-GO decision process

QE gathers the result report, the list of discrepancies, and the time required of the 2nd round (including the additional round), and PO decides under the following conditions, by one week before the switchover day, at the weekly occasion for decisions after business hours. In an urgent case, the decision may be made in the shop. The result of the decision and the reason are recorded in a `decision` item in the project register.

- GO: All items of the pass/fail criteria passed. The provisional switchover day is confirmed, and the work goes on to the procedure of the day in `cop-index`.
- Conditional GO: The time required, counts, outstanding credit balances, inventory quantities, and serious failures passed; the causes of the remaining discrepancies and how to correct them are known; and QE can confirm that they were corrected in the read-aloud check on the day before the switchover day. PO records the conditions and the deadline for the check in a `decision` item in the project register, and confirms the switchover day.
- NO-GO: A serious failure remains, the upper limit of reruns was exceeded, or the time required does not fit within the temporary closure. The switchover day is postponed, and PO decides the dates again and plans the rehearsal again.

## 9. Related documents

- Separate volumes: (this document only)
- [[specdojo:mip-index-sample|Migration Plan: Overview]]: The success conditions and who judges them, the business downtime, and the decision that determines the switchover day. When it changes, revise the pass/fail criteria and the GO/NO-GO decision process.
- [[specdojo:dmd-index-sample|Data Migration Design (Overall Structure)]]: The `run_id` conventions, and the common verification policy and tolerances. When it changes, revise the verification viewpoints and the test environment / data preparation.
- [[specdojo:dmd-sample|Data Migration Design: Customer Ledger and Outstanding Credit Balances]]: The method of comparing the outstanding credit balances and the estimate of the time required.
- `cop-index`: The procedure and decision points of the switchover day. When it changes, revise the number of rehearsals and schedule, the verification viewpoints, and the time required in the pass/fail criteria.
- `otp-index`: The operation of parallel recording and the contact point after the switch of the authoritative source. The viewpoints of the business scenarios are passed between the two documents.
