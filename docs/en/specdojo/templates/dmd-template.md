---
specdojo:
  id: specdojo:dmd-template
  type: template
  status: draft
  rulebook: specdojo:dmd-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:dmd-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: bfd17a5e99345b06aa4e14a3393666d3c87654d5fe34e2225f33d6d6a650f334
    date: "2026-12-28"
---

# Data Migration Design: _TARGET_NAME_

## 1. Overview (_TERM_)

_TODO_: Fill in the content of the target data and the range of the migration in 1 to 3 lines. Show the premises (the migration method, migration period, and higher-level success conditions) by reference.

## 2. Target data details (tables / period / extraction conditions / estimated counts)

_TODO_: Fill in how the handling of the extraction method corresponds to the common policy of the entry point.

| Target          | Period / extraction conditions | Method (full / incremental) | Increment basis (column / key / reference time) | Estimated count   | Notes  |
| --------------- | ------------------------------ | --------------------------- | ----------------------------------------------- | ----------------- | ------ |
| _SOURCE_OBJECT_ | _PERIOD_AND_CONDITION_         | _FULL_OR_DELTA_             | _DELTA_KEY_                                     | _COUNT_AND_BASIS_ | _NOTE_ |

<!-- If the count or increment basis is undetermined, do not write a guessed value; write _UNDECIDED_ and who decides it and when. For a field that does not apply in a migration by manual entry, write “None” and the reason. -->

## 3. Data mapping

_TODO_: Fill in the one-to-many and many-to-one relationships, the handling of primary keys and referential integrity (keep / renumber / conversion table), and the premises of the loading order.

| Old data      | New data      | Conversion / additional information |
| ------------- | ------------- | ----------------------------------- |
| _SOURCE_ITEM_ | _TARGET_ITEM_ | _CONVERSION_OR_NOTE_                |

## 4. Conversion rules

<!-- For each rule, write the target field, the rule, and the basis (reference table or specification ID). -->

- _CONVERSION_RULE_

## 5. Exclusion rules

| Exclusion condition   | Reason             | Impact on the business   |
| --------------------- | ------------------ | ------------------------ |
| _EXCLUSION_CONDITION_ | _EXCLUSION_REASON_ | _IMPACT_AND_ALTERNATIVE_ |

_TODO_: Fill in how to keep a note of the excluded records (the count, the reason, and how to identify the rows).

## 6. Migration procedure (manual / batch / tool)

| Step      | Content        | Input        | Output        | Unit of execution (job / command) | Notes  |
| --------- | -------------- | ------------ | ------------- | --------------------------------- | ------ |
| _STEP_NO_ | _STEP_CONTENT_ | _STEP_INPUT_ | _STEP_OUTPUT_ | _STEP_UNIT_                       | _NOTE_ |

<!-- In the notes, write the condition for starting the step and the handling when it cannot proceed. For a step of manual entry, write “Manual”, the person who does it, and when, in the unit of execution. -->

## 7. Performance / time estimates

| Step               | Premises of the calculation | Estimate   | When it is done |
| ------------------ | --------------------------- | ---------- | --------------- |
| _STEP_NO_AND_NAME_ | _ESTIMATE_BASIS_            | _DURATION_ | _TIMING_        |

_TODO_: Fill in the target time and the provisional measures for bottlenecks. Make undetermined values `_UNDECIDED_`.

## 8. Logs / re-executability

| Item                             | Policy                |
| -------------------------------- | --------------------- |
| Identification key               | _RUN_ID_POLICY_       |
| Where logs are saved             | _LOG_LOCATION_        |
| Method of idempotency            | _IDEMPOTENCY_METHOD_  |
| Whether re-execution is possible | _RERUN_CONDITION_     |
| Invalidation of data             | _INVALIDATION_METHOD_ |

## 9. Verification method (count comparison / sample comparison / key values)

_TODO_: Fill in who decides pass or fail, and where the agreement on the pass criteria is recorded. When you do not create a verification plan, also fill in when and by whom the comparison is done, and the step to return to when it does not match.

| Type of verification | Verification item | Method         | Pass criterion (difference of 0 / tolerance ε) | Evidence            |
| -------------------- | ----------------- | -------------- | ---------------------------------------------- | ------------------- |
| _CHECK_KIND_         | _CHECK_ITEM_      | _CHECK_METHOD_ | _CRITERIA_AND_REASON_                          | _EVIDENCE_LOCATION_ |

<!-- Limit the evidence to a reference to its storage location, and do not place values of actual records, personal information, or connection information. -->

## 10. Related documents

<!-- When you do not create `dmd-index` or a verification plan, write that it is not created and the reason. -->

- `dmd-index`: _INDEX_ROLE_
- _RELATED_DOC_: _RELATION_
