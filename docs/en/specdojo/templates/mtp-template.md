---
specdojo:
  id: specdojo:mtp-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:mtp-index
      type: test
      status: draft
      rulebook: specdojo:mtp-rulebook
      based_on:
        - _PROJECT_ID_:mip-index
        - _PROJECT_ID_:dmd-index
      supersedes: []
  translated_from:
    locale: ja
    source_hash: ae5716a7b96fb96290f859d0aeff227adcbe1ffa6fdfc37513607862cc75cabc
    date: "2026-12-23"
---

# Migration Test Plan: _PROJECT_NAME_

## 1. Overview (index)

_TODO_: Describe in 1 to 3 lines what is migrated, and what is checked in advance with the rehearsal. In `mtp-<term>`, also write what the target includes and does not include.

## 2. Number of rehearsals and schedule

| Round  | Planned date | Purpose | Completion condition |
| ------ | ------------ | ------- | -------------------- |
| _TODO_ | _TODO_       | _TODO_  | _TODO_               |

## 3. Test environment / data preparation

_TODO_: Describe the environment and its prerequisite settings, the data set ID, the initialization and cleanup, the Role code of the owner of the data preparation, and the reference to the procedure.

## 4. Verification viewpoints (counts / differences / business scenarios)

| Viewpoint | Method | Expected value |
| --------- | ------ | -------------- |
| _TODO_    | _TODO_ | _TODO_         |

## 5. Pass/fail criteria

| Item   | Criterion | Judged by |
| ------ | --------- | --------- |
| _TODO_ | _TODO_    | _TODO_    |

## 6. Handling of discrepancies (accept / correct / rerun)

| Category             | Handling | Judged by | Copied to |
| -------------------- | -------- | --------- | --------- |
| Within the tolerance | _TODO_   | _TODO_    | _TODO_    |
| Over the tolerance   | _TODO_   | _TODO_    | _TODO_    |
| Serious failure      | _TODO_   | _TODO_    | _TODO_    |

_TODO_: Describe the upper limit of reruns (number of times and deadline) and who judges it.

## 7. Result report format

_TODO_: Describe where the results are reported.

| Item   | What to write |
| ------ | ------------- |
| _TODO_ | _TODO_        |

## 8. GO/NO-GO decision process

_TODO_: Describe who decides, the evidence referred to, and the conditions for deciding GO, conditional GO, and NO-GO.

## 9. Related documents

- _TODO_: Describe the navigation links to `mtp-<term>` in the form `[[doc-id]]`. If there are no separate volumes, write `(this document only)`.
