---
specdojo:
  id: specdojo:imp-business-template
  type: template
  status: draft
  rulebook: specdojo:imp-business-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:imp-business-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 2715b9fc4ea086453673d9f427a2f169d785612170e6a8efbeec2e93de61d91c
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

## 1. Purpose and scope of application

<!-- Write the ID of the target change request (`PJR-XXXX`; without a ticket, the ID of the document used as the basis), the target business areas, and the target period in 2 to 4 lines. Also write the ticket in `based_on`. -->

_TODO_: Based on the following overview, write what this document decides, with the target change request, business areas, and period: _DELIVERABLE_OVERVIEW_

## 2. Overview of the change request

- Background: _CHANGE_BACKGROUND_
- Request: _CHANGE_REQUEST_CONTENT_
- Aim: _CHANGE_AIM_

The following table shows the success conditions and how they are judged.

<!-- Write each success condition with an indicator and a threshold, or with the state to be achieved. -->

| Success condition   | Current value   | Measurement method   |
| ------------------- | --------------- | -------------------- |
| _SUCCESS_CONDITION_ | _CURRENT_VALUE_ | _MEASUREMENT_METHOD_ |

## 3. Impact analysis summary

The following table shows the conditions that separate high, medium, and low for each evaluation viewpoint.

<!-- Add a row for each evaluation viewpoint you adopt. -->

| Evaluation viewpoint   | High             | Medium             | Low             |
| ---------------------- | ---------------- | ------------------ | --------------- |
| _EVALUATION_VIEWPOINT_ | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |

Aggregation rule: _AGGREGATION_RULE_

The following table shows the count and the priority response for each degree of impact. The count is the number of rows in “Detailed impact list”.

<!-- Write `Needed` or `Not needed` in “Priority response”. -->

| Degree of impact | Count   | Main affected business operations | Priority response   |
| ---------------- | ------- | --------------------------------- | ------------------- |
| High             | _COUNT_ | _MAIN_TARGETS_                    | _PRIORITY_RESPONSE_ |
| Medium           | _COUNT_ | _MAIN_TARGETS_                    | _PRIORITY_RESPONSE_ |
| Low              | _COUNT_ | _MAIN_TARGETS_                    | _PRIORITY_RESPONSE_ |

_TODO_: Write the order in which to start. When you give different ranks to items with the same degree of impact, write the reason as well.

## 4. Detailed impact list

The following table shows the need for change, the degree of impact, the response, and the basis for the decision for each business operation.

<!-- Add a row for each business operation. “Need for change” is `Needed` / `Not needed`, “Degree of impact” is `High` / `Medium` / `Low`, and “Response” is `Implement` / `Alternative` / `Defer`. In “Basis for the decision”, write the reason for the need for change, and the result of applying the scale and the aggregation rule to the facts for each viewpoint. In “Notes”, write constraints, premises, related documents, and an overview of the impact that spreads. -->

| Affected business operation | Need for change | Degree of impact | Response          | Basis for the decision | Notes   |
| --------------------------- | --------------- | ---------------- | ----------------- | ---------------------- | ------- |
| _TARGET_BUSINESS_           | _CHANGE_NEED_   | _IMPACT_LEVEL_   | _RESPONSE_POLICY_ | _DECISION_BASIS_       | _NOTES_ |

## 5. Response

The following table shows the response items in descending order of the degree of impact, with the premises for starting and the done criteria.

<!-- Write the owner with a Role code. Write the done criteria as a state from which completion can be judged by a deliverable or a check result. -->

| Degree of impact | Response item   | Due date   | Owner        | Premises   | Done criteria   |
| ---------------- | --------------- | ---------- | ------------ | ---------- | --------------- |
| _IMPACT_LEVEL_   | _RESPONSE_ITEM_ | _DUE_DATE_ | _OWNER_ROLE_ | _PREMISES_ | _DONE_CRITERIA_ |

<!-- Add a line for each deferral or alternative. If there is none, delete the following line. -->

- Deferral or alternative for _TARGET_BUSINESS_: _REEVALUATION_CONDITION_ (re-evaluation due: _REEVALUATION_DUE_DATE_)

## 6. Unresolved matters

The following table shows the open questions whose information is missing for the decision or response, and how they are handled until decided.

<!-- Write the owner with a Role code. Follow the rulebook for the conditions for copying to the project register. If nothing applies, delete the table and write “None”. -->

| Open question   | Missing information   | Impact on decisions and responses | Interim handling   | Decision deadline   | Owner        | Register item copied to |
| --------------- | --------------------- | --------------------------------- | ------------------ | ------------------- | ------------ | ----------------------- |
| _OPEN_QUESTION_ | _MISSING_INFORMATION_ | _DECISION_IMPACT_                 | _INTERIM_HANDLING_ | _DECISION_DEADLINE_ | _OWNER_ROLE_ | _REGISTER_ITEM_         |
