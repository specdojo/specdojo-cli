---
specdojo:
  id: specdojo:bes-index-template
  type: template
  status: draft
  rulebook: specdojo:bes-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:bes-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 53cc9c6aeb43e615d28d8c61f8dfc2e38263b4774e6406e3eef77e6d08002ee3
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

_TODO_: Based on the following overview, write the range the list covers (which process areas of the higher-level conceptual data flow diagram) and the occurrences not included in the list: _DELIVERABLE_OVERVIEW_

The source of the starting events is _OVERVIEW_CDFD_LINK_, and that document is the authoritative source for the area IDs, the area names, and the wording of the starting events.

_TODO_: Write who uses the list and for what.

The steps after an event is received are left to the business process specifications (BPS), decision rules to the business rules (BR), the meaning and transitions of statuses to the status definition, and the structure, values, and syntax of factual data to the data model and schemas. An occurrence that cannot be judged from one row is written in an individual business event specification (BES).

## 1. Business event list

<!-- Add a row for each starting event in the higher-level document. For the event ID, write `bes-` followed by a short name of the occurrence (lowercase letters, digits, and hyphens). Write the event name and “What happened” in the past tense as an established fact. In “When it happened”, write which point it is among the request, finalization, and post-processing; in “Conditions for occurrence”, also distinguish the ways in which the event is established if there is more than one. In “Factual data”, write only the information observable at the point of occurrence, by business conceptual names. Keep the row of a retired event, add “(retired)” to the event name, and write the reason, the time, and the successor ID in the conditions for occurrence. -->

| Event ID   | Event name   | Starting area     | What happened      | When it happened  | Who / what      | Conditions for occurrence | Factual data   |
| ---------- | ------------ | ----------------- | ------------------ | ----------------- | --------------- | ------------------------- | -------------- |
| _EVENT_ID_ | _EVENT_NAME_ | _PROCESS_AREA_ID_ | _ESTABLISHED_FACT_ | _OCCURRENCE_TIME_ | _CAUSING_PARTY_ | _OCCURRENCE_CONDITION_    | _FACTUAL_DATA_ |

## 2. Detailing in individual specifications

<!-- If there is no individual business event specification (BES) and none is planned, delete the whole section. -->

The following table maps the business events in the list that are detailed to the individual specifications that define the details.

<!-- For an individual specification that has not been created, write its ID in code notation and “not created”. For the range, write whether it is the whole of the row or only some of the ways in which the event is established. For the reason, write what cannot be judged from one row among the boundary of occurrence, point in time, starting point, conditions for occurrence, factual data, and correlation. -->

| Event ID   | Individual specification | Range to be detailed | Reason for detailing |
| ---------- | ------------------------ | -------------------- | -------------------- |
| _EVENT_ID_ | _INDIVIDUAL_BES_LINK_    | _DETAILING_RANGE_    | _DETAILING_REASON_   |

## 3. Unresolved matters and conditions for approval

<!-- If there is no unresolved or inferred content, delete the whole section. -->

### 3.1. Unresolved matters

<!-- Add a row for each open question. Put `_UNDECIDED_` at the beginning for a pending decision, and `_ASSUMPTION_` for a provisional value. In the impact and interim handling, also write the rows to correct once it is decided. -->

| Open question                | Impact and interim handling   |
| ---------------------------- | ----------------------------- |
| _UNDECIDED_: _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ |

### 3.2. Comparison results and conditions for treating the list as finalized input

The following table shows the results of the comparisons carried out before the list is made finalized input to downstream documents, and the handling as finalized input.

<!-- For a row that has not been compared, write “Not carried out” in the result, and write in the handling the range excluded from the finalized input. -->

| What was checked                                                                                     | Result              | Handling as finalized input |
| ---------------------------------------------------------------------------------------------------- | ------------------- | --------------------------- |
| Correspondence between all areas and starting events of the higher-level document and the valid rows | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
| Blanks in required columns                                                                           | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
| Format and duplication of event IDs                                                                  | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
| Judging occurrence and non-occurrence from each row                                                  | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
| Detailing correspondence and references from the individual business event specifications            | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
| Comparison of the factual data with the data model                                                   | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_     |
