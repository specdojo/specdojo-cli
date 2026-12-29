---
specdojo:
  id: specdojo:dmd-index-template
  type: template
  status: draft
  rulebook: specdojo:dmd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:dmd-index-rulebook
  translated_from:
    locale: ja
    source_hash: 8279b08447c276974488d4f49ef05ae72d022cc64f1dc66d5efc0eee5634adf2
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

## 1. Overview (index)

_TODO_: Based on the following overview, write the purpose of the migration (reproducibility and ensuring quality) and the scope in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

Write the conversion and the execution procedure of each target in the data migration design of that target (a document whose name starts with `dmd-`), and write only the common rules in this document.

## 2. Common policy (extraction / conversion / exclusion / idempotency / logs)

- Extraction method: _FULL_OR_DELTA_AND_REASON_
- Conversion: _CONVERSION_PRINCIPLE_AND_BASIS_
- Exclusion: _EXCLUSION_PRINCIPLE_AND_RECORD_
- Idempotency: _IDEMPOTENCY_METHOD_AND_RERUN_CONDITION_
- Logs: _REQUIRED_LOG_ITEMS_

<!-- When you choose incremental, also write the increment basis (field, key, and reference time) in the extraction method. Include `run_id` in the required log items. -->

## 3. `run_id` conventions (naming / numbering / recording / how to refer)

| Item            | Rule                      |
| --------------- | ------------------------- |
| Naming          | _RUN_ID_FORMAT_           |
| Numbering       | _RUN_ID_NUMBERING_RULE_   |
| Where to record | _RUN_ID_RECORD_LOCATION_  |
| How to refer    | _RUN_ID_REFERENCE_METHOD_ |

<!-- Make the naming a form from which the execution date, target, and round can be identified. In how to refer, write how the logs, loaded data, and comparison reports are linked with the same `run_id`. -->

## 4. Common verification policy (types / criteria / evidence / storage)

<!-- Add a row for each type. For the pass criterion, write a difference of 0, or a tolerance ε and its reason. -->

| Type                 | What is compared     | Pass criterion        |
| -------------------- | -------------------- | --------------------- |
| Count comparison     | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |
| Sample comparison    | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |
| Key value comparison | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |

- When and how to compare: _COMPARISON_TIMING_AND_PROCEDURE_
- Judging pass or fail: _ASSESSOR_ROLE_AND_FAILURE_HANDLING_
- Evidence: _EVIDENCE_NAMING_AND_LOCATION_
- Retention period: _EVIDENCE_RETENTION_PERIOD_

<!-- Make a value that has not been decided `_UNDECIDED_`, and write who decides it. -->

## 5. List of targets (scope / out of scope / owner / corresponding documents)

The targets and what is out of scope match the list of migration targets in `mip-index`.

<!-- Add a row for each target and each item that is out of scope. Write the owner with a Role code in the member definitions. For what is out of scope, use “-” for the policy, owner, and corresponding DMD, and write the reason in the last column. -->

| Category          | Target (logical name)   | Old → new                       | Policy (full / incremental) | Owner        | Corresponding DMD | Correspondence with `mip-index` and reason for exclusion |
| ----------------- | ----------------------- | ------------------------------- | --------------------------- | ------------ | ----------------- | -------------------------------------------------------- |
| _TARGET_CATEGORY_ | _TARGET_LOGICAL_NAME_   | _OLD_LOCATION_ → _NEW_LOCATION_ | _FULL_OR_DELTA_             | _OWNER_ROLE_ | _DMD_TERM_LINK_   | _PLAN_CORRESPONDENCE_                                    |
| Out of scope      | _EXCLUDED_LOGICAL_NAME_ | _OLD_LOCATION_ → -              | -                           | -            | -                 | _EXCLUSION_REASON_                                       |

## 6. Related documents

<!-- Add an item for the data migration design of each target. If there are no separate volumes, write “(this document only)”. For a document that does not exist yet, use code notation instead of a link. -->

- _DMD_TERM_LINK_: _DOCUMENT_ROLE_
- `mip-index`: _DOCUMENT_ROLE_
- _RELATED_DOC_LINK_: _DOCUMENT_ROLE_
