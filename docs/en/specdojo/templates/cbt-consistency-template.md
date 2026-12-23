---
specdojo:
  id: specdojo:cbt-consistency-template
  type: template
  status: draft
  rulebook: specdojo:cbt-consistency-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-consistency-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 57873fc189477fcc1de42d10f0fc830ed620caff485c03a785066a2ff09c6af9
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write in 1 to 3 sentences the target contract list (document ID), the testing policy to follow (document ID), where the checks are run, and where the check records are put.

## 2. List of checks

<!-- One comparison per row. The type is exactly one of compatibility, refinement, backward compatibility, and validity. The means is one of type check, schema validation, schema diff check, comparison between documents, trace, and record of a human check. In a trace, count the record files of rows checked by people as the corresponding tests, and look at whether they passed at the gate of the stage of the row. Do not write the results of the checks or the discrepancies found; leave them to the CI report and the authoritative sources. -->

The following table shows, for each comparison, what discrepancy is checked by which means, and by which result pass or fail is decided.

| Contracts compared                                              | Type   | Means  | How pass or fail is decided | Trigger to run | Where results are put |
| --------------------------------------------------------------- | ------ | ------ | --------------------------- | -------------- | --------------------- |
| _CONTRACT_PAIR_: IDs and items of the two authoritative sources | _TODO_ | _TODO_ | _TODO_                      | _TODO_         | _TODO_                |

## 3. Records of human checks

<!-- Write only the judgments of comparisons and of the validity of scenario contracts. For contracts for which people check the result of running something, follow “Records of tests performed by people” in the rules of the test implementation. -->

The following table shows, for each comparison checked by people, the role that checks, what to record, and the handling of nonconformity and hold.

| Comparison         | Role that checks | What to record | Handling of nonconformity and hold |
| ------------------ | ---------------- | -------------- | ---------------------------------- |
| _REVIEWED_PAIRING_ | _TODO_           | _TODO_         | _TODO_                             |

## 4. Notes / future issues

<!-- Optional section. If there are no undecided comparisons, delete the whole section. Write with _UNDECIDED_ / _ASSUMPTION_. -->

The following table shows the undecided comparisons, the affected rows, and the handling until they are decided.

| Open question | Affected rows | Handling until decided |
| ------------- | ------------- | ---------------------- |
| _TODO_        | _TODO_        | _TODO_                 |
