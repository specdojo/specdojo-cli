---
specdojo:
  id: specdojo:kinuya-accounting-bes-journal-file-issued-sample
  type: requirement
  status: draft
  rulebook: specdojo:bes-rulebook
  based_on:
    - specdojo:kinuya-accounting-bps-monthly-journal-file-sample
  translated_from:
    locale: ja
    source_hash: 865e6f4862777d7570323309b8b8129578b908b4961645c8fbbcdbd7b3c36ddf
    date: "2026-12-29"
---

# Business Event: The Monthly Journal File Was Finalized

To avoid confusing a file whose entries are still being created, or a file that was created but not checked by the shop representative, with a file that may be imported, define the fact that the shop representative finalized the monthly journal file. This definition is usable if it lets readers judge whether the import reconciliation may be started.

_UNDECIDED_: The higher-level business event list (`bes-index-accounting`) has not been created, so this event has not been checked against the corresponding event in the list. For the time being, judge occurrences by the boundaries in “What happened” and “When it happened” of this document. When the list is created, compare this event with the corresponding event, and revise the same chapters of this document if the boundary or the point in time differs.

## 1. What happened

The shop representative checked the entry count, debit total, and credit total of the entries to include in the import for the target month, and finalized one monthly journal file. One occurrence is the finalization of one file for one target month.

Creating the entries (S-02 and S-03 of [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample|Monthly Journal File Creation]]) and importing them into the cloud accounting service ([[specdojo:kinuya-accounting-bes-import-reconciled-sample|The Monthly Import Was Reconciled]]) are not included. When no file was created because the decision was nothing to import or out of fiscal year, this event does not occur.

## 2. When it happened

The point at which the shop representative checked the entry count and totals in S-04 and finalized the file. It is neither the point at which the entries were all created nor the point at which the file was imported. When the file for the same target month is recreated, the event occurs for each newly finalized file.

## 3. Who / what

| Starting point category | Requesting party    | Party that establishes the fact | Responsibilities and differences of each party                                                                                                       |
| ----------------------- | ------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Person                  | Shop representative | Shop representative             | The shop representative checks the entry count and totals and finalizes the file. The Kinuya system creates the entries and records the finalization |

The Kinuya system means the mechanism that creates the entries and records the finalization by the shop representative. It does not make the decision to finalize.

## 4. Conditions for occurrence

- Every business day of the target month has a finalized closing, and there is at least one entry to include (I-02 and I-07 of [[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]]).
- For the new entries of the target month, the total of Sales and the total of Purchases matched the total sales and the total purchase amount in sales management, respectively, for the closing dates and categories of those entries. This condition is not used for a fix file that has no new entries.
- Conditions under which it does not occur: the decision returned nothing to import, out of fiscal year, or undecidable, or the total of either sales or the purchase amount does not match. The import and reconciliation after the finalization are delegated to the import reconciliation.

## 5. Factual data

| Item                          | Business meaning                                                                | Condition under which it is needed |
| ----------------------------- | ------------------------------------------------------------------------------- | ---------------------------------- |
| Target month                  | The month that the file covers                                                  | Always                             |
| File identification           | Distinguishes files recreated for the same target month                         | Always                             |
| Entry count                   | The number of entries contained in the file                                     | Always                             |
| Debit total and credit total  | The totals of the amounts of the entries contained in the file (yen)            | Always                             |
| Closings contained            | Whether each is new, a reversal, or corrected, and its closing date and version | Always                             |
| Date and time of finalization | The point at which the shop representative finalized the file                   | Always                             |

The file identification is the unit compared with the import log. Even when the same closing is contained in two files, the import log distinguishes which one was reconciled. The physical format is defined in the business data dictionary (`bdd-accounting`, not created).

| Confirmation example | Situation                                                                                                                   | Occurrence                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1                    | The January file was finalized                                                                                              | Once                                             |
| 2                    | The January file was finalized; an error was noticed before the import, and the file was recreated and finalized            | Twice (with different file identifications)      |
| 3                    | An attempt was made to create the already reconciled January file again, and the result was nothing to import               | Does not occur                                   |
| 4                    | The reconciliation of the December file did not match, and a fix file whose target month is the same December was finalized | Once more (with a different file identification) |
