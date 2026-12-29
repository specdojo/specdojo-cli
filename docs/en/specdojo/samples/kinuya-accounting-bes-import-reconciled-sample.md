---
specdojo:
  id: specdojo:kinuya-accounting-bes-import-reconciled-sample
  type: requirement
  status: draft
  rulebook: specdojo:bes-rulebook
  based_on:
    - specdojo:kinuya-accounting-bps-import-reconciliation-sample
  translated_from:
    locale: ja
    source_hash: 6de13dbd49a27ed0d3de2685795de6e4be7940fa52722eff9eb80c767b655e7d
    date: "2026-12-29"
---

# Business Event: The Monthly Import Was Reconciled

To avoid confusing the import into the cloud accounting service with the fact that the imported result matched the file, define the fact that the shop representative reconciled the result of the import and confirmed that it matched. This definition is usable if it lets readers judge when the reconciled closings used by the next decision were established.

_UNDECIDED_: The higher-level business event list (`bes-index-accounting`) has not been created, so this event has not been checked against the corresponding event in the list. For the time being, judge occurrences by the boundaries in “What happened” and “When it happened” of this document. When the list is created, compare this event with the corresponding event, and revise the same chapters of this document if the boundary or the point in time differs.

## 1. What happened

For the result of importing one monthly journal file, the shop representative confirmed that the registered entry count, debit total, and credit total matched the file, and recorded the closings contained in the file in the import log as reconciled. One occurrence is a match in the reconciliation of one file.

The state in which the import has only been run and not reconciled, and the result of checking the registration of each closing after a mismatch (duplicate registration or unregistered), are not included. When a fix file after a mismatch matches (the file for the next month; for December, a file whose target month is the same December), this event occurs for that fix file. In a month with 0 entries to include, it does not occur because there is no file to reconcile.

## 2. When it happened

The point at which the shop representative recorded the reconciled closings in the import log in S-03 of [[specdojo:kinuya-accounting-bps-import-reconciliation-sample|Import Reconciliation]]. It is not the point at which the cloud accounting service finished the registration.

## 3. Who / what

| Starting point category | Requesting party    | Party that establishes the fact | Responsibilities and differences of each party                                                                                                                         |
| ----------------------- | ------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Person                  | Shop representative | Shop representative             | The shop representative imports, compares, and records that the closings are reconciled. The cloud accounting service only shows the registered entry count and totals |

## 4. Conditions for occurrence

- All three items, the entry count, debit total, and credit total, matched the file.
- The import log has no record that the same file has been reconciled.
- Conditions under which it does not occur: any of the three items does not match, or the import was canceled (an unregistered account, or a different fiscal year). The decision that uses the reconciled closings is delegated to [[specdojo:kinuya-accounting-br-monthly-import-content-sample|Decision on Entries to Include in the Monthly Import]], and the creation of the confirmation report to [[specdojo:kinuya-accounting-bps-advisor-report-sample|Monthly Confirmation Report for the Tax Accountant]].

## 5. Factual data

| Item                   | Business meaning                                                                 | Condition under which it is needed |
| ---------------------- | -------------------------------------------------------------------------------- | ---------------------------------- |
| File identification    | The file that was reconciled. The same as in the event in which it was finalized | Always                             |
| Target month           | The month that the file covers                                                   | Always                             |
| Reconciled closings    | The closing dates and versions of the closings contained in the file             | Always                             |
| Entry count and totals | The entry count, debit total, and credit total that matched                      | Always                             |
| Reconciliation date    | The date on which the shop representative recorded the closings as reconciled    | Always                             |

The file identification correlates this event with [[specdojo:kinuya-accounting-bes-journal-file-issued-sample|The Monthly Journal File Was Finalized]]. A reconciled closing is the unit that the next decision compares by the pair of closing date and version, not by the file identification. The physical format is defined in the business data dictionary (`bdd-accounting`, not created).

| Confirmation example | Situation                                                                                                    | Occurrence                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 1                    | The January file was imported, and the three items matched                                                   | Once                                                  |
| 2                    | The January file was imported twice, and the entry count doubled                                             | Does not occur (recorded as a duplicate registration) |
| 3                    | The February file reversed the duplicate registration of January, and the February file matched              | Once, for the February file                           |
| 4                    | The December file did not match, and the December fix file imported before switching the fiscal year matched | Once, for the fix file                                |
