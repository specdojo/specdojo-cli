---
specdojo:
  id: specdojo:cdsd-template
  type: template
  status: draft
  rulebook: specdojo:cdsd-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:cdsd-rulebook
  translated_from:
    locale: ja
    source_hash: 9b3a2aa40bfe34ddfd1b24918aa15e487b1793d7b8ee094d2809137ddc208ff6
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Add `based_on` to the frontmatter only when you have read a created document and used it as the direct basis. -->

## 1. Overview

_TODO_: Based on the following overview, write the intended audience, the usage situations, the business issues and the impact of leaving them unaddressed, and the expected decisions: _DELIVERABLE_OVERVIEW_

- Scope: _IN_SCOPE_AND_BASIS_
- Out of scope: _OUT_OF_SCOPE_AND_BASIS_

## 2. Conceptual data store list

The following table shows the management units in the scope, and the situations in which each is updated and used.

<!-- Add a row for each independent management unit. Do not split a unit only because there are multiple files; split it when the authoritative-source category, level of detail, or responsibility for updates differs. Do not list all fields in “Main content”. In “Update timing”, write “Event”, “Daily”, “Monthly”, “Yearly”, “As needed”, or the like, with the trigger in parentheses. -->

| Data store name   | Corresponding processes | Main content   | Update timing               | Level of detail  | Main uses           |
| ----------------- | ----------------------- | -------------- | --------------------------- | ---------------- | ------------------- |
| _DATA_STORE_NAME_ | _RELATED_PROCESSES_     | _MAIN_CONTENT_ | _UPDATE_TIMING_AND_TRIGGER_ | _RECORDING_UNIT_ | _USER_AND_DECISION_ |

_TODO_: If the way the management units are divided would be misunderstood from the table alone, write the reason.

## 3. Authoritative-source categories and responsibility for updates

### 3.1. Generation sources and constraints on use

The following table shows, for each data store, what is the authoritative source and who updates and checks it.

<!-- Write every row of the list with the same name. For an authoritative source, write what the information determines; for derived and reference information, write the generation source, the trigger for regeneration, and the reference time. Write the persons in charge with Role codes. -->

| Data store name   | Authoritative-source category and generation source | Constraints on handling | In charge of updating | In charge of checking |
| ----------------- | --------------------------------------------------- | ----------------------- | --------------------- | --------------------- |
| _DATA_STORE_NAME_ | _SOURCE_CATEGORY_AND_ORIGIN_                        | _HANDLING_CONSTRAINTS_  | _UPDATE_OWNER_ROLE_   | _CHECK_OWNER_ROLE_    |

_TODO_: Write the processes that update the data stores separately from those that only refer to them.

### 3.2. Handling of corrections and inconsistencies

The following table shows the next action and the person who receives it for each situation of correction or inconsistency.

<!-- For the detailed procedure, refer to the operations procedure or the like, and do not copy it. -->

| Situation                 | Next action                     | Received by     |
| ------------------------- | ------------------------------- | --------------- |
| _INCONSISTENCY_SITUATION_ | _NEXT_ACTION_AND_PROCEDURE_REF_ | _RECEIVER_ROLE_ |

## 4. Related specifications and verification

### 4.1. Mapping of references for each management unit

The following table shows, for each data store, the documents that are the basis for its definition and what is compared with those documents.

<!-- Write every row of the list. For a document that has not been created, write its ID in code notation and “not created”. In what is compared, write which of the name, content, level of detail, inputs and outputs, and place of management is compared. -->

| Data store name   | Basis and references   | What is compared     |
| ----------------- | ---------------------- | -------------------- |
| _DATA_STORE_NAME_ | _BASIS_DOCUMENT_LINKS_ | _COMPARISON_CONTENT_ |

### 4.2. Comparison procedure and acceptance criteria

Accept the document when all the pass criteria in the following table are met.

<!-- Add a row for each data store. For data that can be validated with a schema, write in the checking procedure the schema to apply or a reference to the validation procedure. -->

| Target                      | Checking procedure                                                                                                                                               | Pass criterion                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage of the list        | Compare the scope in “Overview” with the rows of the list                                                                                                        | 0 gaps and duplicates                                                                                                                               |
| Boundaries and dependencies | Compare the rows of the list with the tables of the authoritative-source categories and of the mapping of references, and with the definitions in the references | The targets in the tables match, and the generation sources, persons in charge, and constraints do not contradict the definitions in the references |
| _DATA_STORE_NAME_           | _CHECK_PROCEDURE_                                                                                                                                                | _PASS_CRITERION_                                                                                                                                    |

_TODO_: Write where the results of the comparison are recorded, and who corrects mismatches and compares again.

## 5. Matters to confirm and impact of changes

<!-- When there are undecided matters, gaps, contradictions, revisions, or retirements, add a row for each open question. If there are none, delete the table and write “None”. -->

| Open question                | Impact and interim handling   |
| ---------------------------- | ----------------------------- |
| _UNDECIDED_: _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ |
