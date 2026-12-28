---
specdojo:
  id: specdojo:mtp-recipe
  type: recipe
  status: draft
  rulebook: specdojo:mtp-rulebook
  sample: specdojo:mtp-sample
  translated_from:
    locale: ja
    source_hash: 67e9814174f14a6f8c5d3bb4668409ffff9686183d463859c280dc184c33f8f8
    date: "2026-12-28"
---

# Migration Test Plan Recipe

This recipe shows how to turn the number of rehearsals and their viewpoints into pass/fail criteria and evidence with which GO/NO-GO can be decided.

## 1. How to use this recipe

- Turn the success conditions of the migration (Why) into what is checked and when (What), decide the criteria and the handling of discrepancies (How), and make it possible to trace from the result report to the decision (Trace).

## 2. Information to collect

| Item                 | Information to collect                             | Where to get it                         |
| -------------------- | -------------------------------------------------- | --------------------------------------- |
| Success conditions   | Allowable downtime and decision points             | `mip-index`                             |
| What is verified     | Counts, key values, and tolerances                 | `dmd-*`                                 |
| Procedure on the day | Steps to check and decision points                 | `cop-*`                                 |
| Check of operations  | Monitoring and contact points after the switchover | `otp-*`                                 |
| Who judges           | Role codes already adopted                         | Role definition of the adopting project |

## 3. Overall procedure

Place all of the following 9 sections in the deliverable, in this order: “Overview (`index` / `<term>`)”, “Number of rehearsals and schedule”, “Test environment / data preparation”, “Verification viewpoints (counts / differences / business scenarios)”, “Pass/fail criteria”, “Handling of discrepancies (accept / correct / rerun)”, “Result report format”, “GO/NO-GO decision process”, and “Related documents”. When you write them, proceed in the following order, not in the order of the sections.

1. Write the pass/fail criteria first. Unless the criteria are decided, the viewpoints and the handling of discrepancies cannot be decided.
2. Write the verification viewpoints, the handling of discrepancies, and the result report format, in this order.
3. Write the number of rehearsals and schedule, and the test environment / data preparation.
4. Write the GO/NO-GO decision process and the overview. Once the report items are all there, the decision conditions can be stated in terms of evidence.
5. Write the related documents last. Place navigation links to each `mtp-<term>` in `mtp-index`, and to `mtp-index` in `mtp-<term>`. If there are no separate volumes, write `(this document only)`.

## 4. Writing each section

### 4.1. Pass/fail criteria and verification viewpoints

Questions:

- Can the criterion value of each item be measured to say pass or fail?
- Do the tolerances match the values in `dmd-*`?
- Is the person who judges written as a Role code?

Tip: When you are tempted to write “roughly matches”, replace it with a numeric value or a count.

### 4.2. Handling of discrepancies

Questions:

- Are the handling and the person who judges separated for within the tolerance, over the tolerance, and serious failure?
- Can the upper limit of reruns be stated as a number of times and a deadline?
- Which discrepancies are copied to which management record, and by whom?

Tip: Decide the deadline by counting backward from the number of days until production.

### 4.3. Result report format and GO/NO-GO decision process

Questions:

- Do the report items correspond to the evidence referred to in the decision?
- Can the conditions for choosing GO, conditional GO, or NO-GO, and the person who judges, be read from the text?
- For unresolved matters, are the open question and its impact on the migration decision written?

Tip: Do not write the results themselves in this document; keep them where they are reported.

### 4.4. Number of rehearsals and schedule, and test environment / data preparation

Questions:

- Can the purpose and completion condition of each round be used to decide whether to go on to the next round?
- Who does the initialization and the cleanup of the environment?

Tip: Count the dates backward from the switchover day in production, and leave room for a rerun.

### 4.5. Separate volumes (`mtp-<term>`)

Questions:

- Are only the specific viewpoints and decision points written, while the common pass/fail criteria and decision process stay in `mtp-index`?

Tip: Do not restate a tolerance with a value that differs from `mtp-index`.

## 5. Going deeper

1. For each row of the pass/fail criteria, check with which viewpoint it is measured, and remove the rows with no corresponding viewpoint.
2. For each row of the viewpoints, check whether it leads to a success condition or a decision point.
3. For each category of discrepancy, check whether it is closed by either a rerun or copying.

## 6. Good and bad examples

| Viewpoint                 | Good example                                                                 | Bad example                                          |
| ------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------- |
| Pass/fail criteria        | Discrepancy of 0 records in the counts, judged by QE                         | The data roughly matches                             |
| Handling of discrepancies | Rerun once at most, by 3 days before production. Decided by QE               | Rerun as necessary                                   |
| Decision                  | NO-GO if there is a serious failure or the upper limit of reruns is exceeded | The people concerned decide after seeing the results |

## 7. Viewpoints

| Viewpoint        | What to check                                                                          |
| ---------------- | -------------------------------------------------------------------------------------- |
| Measurability    | Every criterion has a criterion value and a person who judges, written as a Role code  |
| Consistency      | The tolerances and decision points do not contradict `dmd-*`, `cop-*`, and `mip-index` |
| How it is closed | Each category of discrepancy has an upper limit of reruns and a place it is copied to  |

## 8. Final checks

- The report items lead to the evidence referred to in the GO/NO-GO decision.
- The results of the rehearsal have not been added to this document.
- The separate volumes do not restate the common criteria.
- Where a required value is undetermined, `_UNDECIDED_:` gives the open question and when it is decided.
