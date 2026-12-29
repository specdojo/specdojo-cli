---
specdojo:
  id: specdojo:cdt-template
  type: template
  status: draft
  rulebook: specdojo:cdt-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:cdt-rulebook
  translated_from:
    locale: ja
    source_hash: ff71527cd18d4e58948ea576afaf08946c6d1824488e226a4f0da5d018d3f2df
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

_TODO_: Based on the following overview, write in 1 sentence who uses this classification to choose what: _DELIVERABLE_OVERVIEW_

## 1. Overview

- Business purpose: _BUSINESS_PURPOSE_
- Target entity: _ENTITY_LOGICAL_NAME_ (_ENTITY_PHYSICAL_NAME_)
- Scope of application: _APPLICATION_SCOPE_
- Users and decisions: _USER_AND_DECISION_
- Boundary of responsibilities: _OUT_OF_SCOPE_DECISIONS_AND_REFERENCES_

## 2. Classification definition

<!-- Add a subsection for each classification axis. The type is one of “Business classification”, “Coding scheme”, and “Dynamic classification”. In the reference to the authoritative source (SSOT), write `schema_ref:` followed by the path and the position of the definition for a schema, `type_ref:` followed by the path and the type identifier for a type, the management source for a dynamic classification, or “None (standalone definition)” for a division whose values are not defined in the implementation. -->

### 2.1. _CLASSIFICATION_NAME_

| Item to define                               | Content                                                 |
| -------------------------------------------- | ------------------------------------------------------- |
| Target entity                                | _ENTITY_LOGICAL_NAME_ (_ENTITY_PHYSICAL_NAME_)          |
| Name of the classification definition        | _CLASSIFICATION_NAME_ (_CLASSIFICATION_ATTRIBUTE_NAME_) |
| Type                                         | _CLASSIFICATION_TYPE_                                   |
| Reference to the authoritative source (SSOT) | _SOURCE_OF_TRUTH_                                       |
| Description                                  | _BUSINESS_DECISION_AND_PURPOSE_                         |

## 3. Business meaning and use of values

<!-- For each classification axis, choose and use the one subsection that fits the definition method; delete the subsections you do not use and renumber the rest. -->

### 3.1. Selecting _CLASSIFICATION_NAME_ (with reference to an authoritative source)

<!-- Add a row for each value of the authoritative source, with none missing or extra. Do not rephrase the name; write the condition for selecting the value and the boundary with values that are easily confused. Do not redefine the allowed values. -->

| Value          | Classification name | Business meaning and use           |
| -------------- | ------------------- | ---------------------------------- |
| _SOURCE_VALUE_ | _VALUE_NAME_        | _SELECTION_CONDITION_AND_BOUNDARY_ |

### 3.2. Selecting _CLASSIFICATION_NAME_ (standalone definition)

<!-- Add a row for each value. When the display names are the same as the classification names, state that after the table. -->

| Value        | Classification name | Display name   | Description and condition that must hold |
| ------------ | ------------------- | -------------- | ---------------------------------------- |
| _VALUE_CODE_ | _VALUE_NAME_        | _DISPLAY_NAME_ | _SELECTION_CONDITION_AND_BOUNDARY_       |

_TODO_: Write the priority and exceptions when conditions overlap, and the handling when none of the values fits.

### 3.3. Managing _CLASSIFICATION_NAME_ (dynamic classification)

<!-- Do not list the current values. Write the attributes and the reference structure in the business data dictionary. -->

| Management item                 | Convention                |
| ------------------------------- | ------------------------- |
| Management source               | _MANAGEMENT_SOURCE_       |
| Permission to create and change | _CREATE_CHANGE_AUTHORITY_ |
| Naming convention               | _NAMING_CONVENTION_       |
| Deletion and archiving          | _DELETE_ARCHIVE_HANDLING_ |

### 3.4. Concrete examples of decision boundaries

<!-- Add a row for each situation in which the choice is unclear. If there are only dynamic classifications, delete the whole subsection. -->

| Situation            | Selection result and next decision | Basis for the boundary |
| -------------------- | ---------------------------------- | ---------------------- |
| _BOUNDARY_SITUATION_ | _SELECTED_VALUE_AND_NEXT_DECISION_ | _BOUNDARY_BASIS_       |

## 4. Relationships with related specifications

<!-- This section is optional. Delete the whole section if this is clear from the overview or elsewhere. -->

The following table shows, for each related specification, which part of the classification in this document it corresponds to and what to check when you make a change.

| Related specification | Relationship with the classification and what to check on a change |
| --------------------- | ------------------------------------------------------------------ |
| _RELATED_SPEC_LINK_   | _RELATION_AND_CHANGE_CHECKS_                                       |
