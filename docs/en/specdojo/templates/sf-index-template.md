---
specdojo:
  id: specdojo:sf-index-template
  type: template
  status: draft
  rulebook: specdojo:sf-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:sf-index-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: a8c14ef7fbbeabe7ad29014c6021de9c058569253b1b2d8c398255869a8d457c
    date: "2026-12-29"
---

# _SYSTEM_NAME_ System Functions Index (Overall Structure)

_TODO_: Based on the following overview, write the target system, the purpose of use of the index, and the scope in one to three sentences: _DELIVERABLE_OVERVIEW_

## 1. Purpose and scope

_TODO_: Write the business problem to solve and what can be decided with the index, with a reference to the higher-level purpose. Also write who uses it for which decision.

The following table shows what the index covers and does not cover.

| Category     | Range          |
| ------------ | -------------- |
| In scope     | _IN_SCOPE_     |
| Out of scope | _OUT_OF_SCOPE_ |

## 2. Function structure

_TODO_: Write the reference to the authoritative source of the business process area divisions, and the reasons when divisions are combined or split.

<!-- Add a row for each function area. In "System responsibility", write what the system does with verbs, such as record, validate, generate, and launch. In "Decisions left to humans", write the decisions that are not systematized, such as approval, finalization, and policy decisions. -->

| Function area   | Abbreviation | Business process area   | System responsibility     | Decisions left to humans |
| --------------- | ------------ | ----------------------- | ------------------------- | ------------------------ |
| _FUNCTION_AREA_ | `<AREA>`     | _BUSINESS_PROCESS_AREA_ | _SYSTEM_RESPONSIBILITIES_ | _HUMAN_DECISION_         |

_TODO_: Write the business process areas that are not systematized and the reasons. When there are none, state that explicitly.

## 3. System functions index

_TODO_: Write the basis of the mappings and how references that have not been created are handled.

<!-- Add a row for each function. A function ID joins `SF-`, the abbreviation of the function area, a hyphen, and a sequence number. You may rename the point of contact column to match the kind of contact, such as "Screen" or "CLI". If there is no point of contact, write the reason. In "Individual specification", write the link to the individual function specification, or its handling, such as "Summarized in this row". -->

| Function ID      | Function name   | Summary            | Business process specification | Point of contact | Individual specification |
| ---------------- | --------------- | ------------------ | ------------------------------ | ---------------- | ------------------------ |
| `SF-<AREA>-<NN>` | _FUNCTION_NAME_ | _FUNCTION_SUMMARY_ | _BUSINESS_PROCESS_SPEC_        | _CONTACT_POINT_  | _INDIVIDUAL_SPEC_        |

<!-- When a point of contact spans several functions, or a function boundary does not match the business process divisions, write it in the next line. Delete it if not applicable. -->

- _RESPONSIBILITY_SHARING_NOTE_

## 4. Unresolved matters

<!-- Delete this section if there are no mappings that have not been compared and no references that have not been created. -->

The following table shows the mappings that have not been compared and the undecided decisions, with the affected function IDs and the interim handling.

| ID     | Open question   | Impact and interim handling   |
| ------ | --------------- | ----------------------------- |
| `Q-01` | _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ |

_TODO_: Write the triggers for comparing the index again and the affected targets to check. Give a reason for each affected target that does not apply.
