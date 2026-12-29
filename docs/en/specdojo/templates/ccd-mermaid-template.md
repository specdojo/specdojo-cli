---
specdojo:
  id: specdojo:ccd-mermaid-template
  type: template
  status: draft
  rulebook: specdojo:ccd-mermaid-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:ccd-mermaid-rulebook
  translated_from:
    locale: ja
    source_hash: c48867815f1b9f00ef079eee3d3943cb76cf5a6510da28b95389f7916de05c7c
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Add `based_on` to the frontmatter only when you have read a business data dictionary and used it as the direct basis. -->

## 1. Purpose and scope of application

_TODO_: Based on the following overview, write who uses the diagram for what decision: _DELIVERABLE_OVERVIEW_

- Target: _TARGET_DOMAIN_AND_POINT_IN_TIME_
- Out of scope: _OUT_OF_SCOPE_

## 2. Conceptual class diagram

<!-- Write only primary keys as attributes. Give every line a role name, and add multiplicities to both ends of parent-child and reference relationships. Use an empty attribute block for a subconcept that inherits its key. Delete the lines you do not use. -->

```mermaid
classDiagram

class _PARENT_CONCEPT_NAME_ {
  _PARENT_KEY_NAME_: PK
}

class _CHILD_CONCEPT_NAME_ {
  _PARENT_KEY_NAME_: PK
  _CHILD_KEY_NAME_: PK
}

class _REFERENCED_CONCEPT_NAME_ {
  _REFERENCED_KEY_NAME_: PK
}

_PARENT_CONCEPT_NAME_ "1" *-- "0..*" _CHILD_CONCEPT_NAME_ : _COMPOSITION_ROLE_NAME_
_CHILD_CONCEPT_NAME_ "0..*" --> "1" _REFERENCED_CONCEPT_NAME_ : _REFERENCE_ROLE_NAME_
```

_TODO_: Add points that would be misunderstood from the diagram alone, such as inherited keys and abstract concepts.

## 3. Associations and basis for multiplicity

### 3.1. Conditions under which each association holds

<!-- Write one row for every association in the diagram. Write multiplicities in the order of the starting side and the destination side, and use “—” for inheritance. -->

| Association (starting point - destination) | Relationship type   | Multiplicity                                        | Role name   | Business reason and basis |
| ------------------------------------------ | ------------------- | --------------------------------------------------- | ----------- | ------------------------- |
| _SOURCE_CONCEPT_ - _DESTINATION_CONCEPT_   | _RELATIONSHIP_TYPE_ | _SOURCE_MULTIPLICITY_ to _DESTINATION_MULTIPLICITY_ | _ROLE_NAME_ | _BUSINESS_REASON_         |

### 3.2. Consistency conditions that the diagram alone cannot show

- _TODO_: Write the conditions that lines alone cannot show, such as the range of uniqueness, the existence of the reference, and whether cycles are allowed.

## 4. Referenced business data dictionaries

<!-- Compare all classes in the diagram. Subconcepts that inherit their key may be written together. For a dictionary that has not been created, write the planned ID in code notation and “not created”. -->

| Entity        | Correspondence of the primary key                 | Referenced business data dictionary |
| ------------- | ------------------------------------------------- | ----------------------------------- |
| _ENTITY_NAME_ | _KEY_NAME_ → _DICTIONARY_FIELD_. _IDENTITY_SCOPE_ | _DICTIONARY_LINK_                   |

## 5. Unresolved matters

<!-- Add rows when there are dictionaries that have not been created, insufficient basis, or contradictions between documents. If there are none, delete the table and write “None”. -->

| Open question   | Impact and current handling   | Condition for resolution and places to correct |
| --------------- | ----------------------------- | ---------------------------------------------- |
| _OPEN_QUESTION_ | _IMPACT_AND_CURRENT_HANDLING_ | _RESOLUTION_AND_PLACES_TO_FIX_                 |
