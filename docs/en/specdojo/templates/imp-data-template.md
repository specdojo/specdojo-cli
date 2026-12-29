---
specdojo:
  id: specdojo:imp-data-template
  type: template
  status: draft
  rulebook: specdojo:imp-data-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:imp-data-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 99fe0352c6ef0c51335b50247dc281c8920140ab6add1257f70dfce300522f68
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

## 1. Purpose and scope of application

<!-- Write the ID of the change request as `PJR-XXXX`. Without a ticket, write the ID of the document used as the basis. Also write the basis in `based_on`. -->

_TODO_: Based on the following overview, write what this document decides, with the target change request: _DELIVERABLE_OVERVIEW_

- Data areas in scope: _TARGET_DATA_AREAS_
- Data areas out of scope: _OUT_OF_SCOPE_DATA_AREAS_AND_REASONS_
- Target period: _TARGET_PERIOD_

<!-- “Target period” runs from the start date to the date on which the check after the migration is completed. -->

## 2. Overview of the change request

- Background: _CHANGE_BACKGROUND_
- Main points of the request: _CHANGE_REQUEST_POINTS_
- Aim: _CHANGE_AIM_

The following table shows the success conditions and how they are judged.

<!-- Write each success condition with an indicator and a threshold, or with the state to be achieved. -->

| Success condition   | What is checked  | Assessment method   |
| ------------------- | ---------------- | ------------------- |
| _SUCCESS_CONDITION_ | _CHECKED_OBJECT_ | _ASSESSMENT_METHOD_ |

## 3. Impact analysis summary

The degree of impact is assessed after applying the following boundary values.

- Allowed downtime: _ALLOWED_DOWNTIME_
- _BOUNDARY_ITEM_: _BOUNDARY_VALUE_

The following table shows the conditions that separate high, medium, and low for each evaluation viewpoint.

<!-- The 4 viewpoints are fixed. Write the conditions by applying the scale in `Impact analysis summary` of the rulebook to the case. -->

| Evaluation viewpoint | High             | Medium             | Low             |
| -------------------- | ---------------- | ------------------ | --------------- |
| Consistency          | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| Availability         | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| Migration difficulty | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| Impact on users      | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |

Aggregation rule: The highest of the assessments by viewpoint is the degree of impact of the row. The counts are totaled from the rows of “Detailed impact list” with the same rule.

The following table shows the count and the priority response for each degree of impact.

<!-- Write `Needed` or `Not needed` in “Priority response”. -->

| Degree of impact | Count   | Main affected data | Priority response   |
| ---------------- | ------- | ------------------ | ------------------- |
| High             | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |
| Medium           | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |
| Low              | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |

## 4. Detailed impact list

The following table shows the need for change, the degree of impact, the response, and the basis for the decision for each data target.

<!-- Add a row for each data target (entity, field, storage). “Need for change” is `Needed` / `Not needed`, “Degree of impact” is `High` / `Medium` / `Low`, and “Response” is `Implement` / `Alternative` / `Defer`. In “Basis for the decision”, write the impact on structure and consistency, on data verification and migration tests, and on implementation changes, leaving the reason for a viewpoint without impact as well. In “Notes”, write constraints, premises, and the IDs of the affected deliverables. -->

| Affected data | Need for change | Degree of impact | Response          | Basis for the decision | Notes   |
| ------------- | --------------- | ---------------- | ----------------- | ---------------------- | ------- |
| _TARGET_DATA_ | _CHANGE_NEED_   | _IMPACT_LEVEL_   | _RESPONSE_POLICY_ | _DECISION_BASIS_       | _NOTES_ |

## 5. Response

The following table shows the response items in descending order of the degree of impact, with the premises for starting and the done criteria.

<!-- Write the owner with a Role code. Write the done criteria as a state from which achievement can be judged, such as matching results in the comparison before and after the migration. -->

| Degree of impact | Response item   | Due date   | Owner        | Premises   | Done criteria   |
| ---------------- | --------------- | ---------- | ------------ | ---------- | --------------- |
| _IMPACT_LEVEL_   | _RESPONSE_ITEM_ | _DUE_DATE_ | _OWNER_ROLE_ | _PREMISES_ | _DONE_CRITERIA_ |

<!-- Add a line for each deferral or alternative. If there is none, delete the following line. -->

- Deferral or alternative for _TARGET_DATA_: _REEVALUATION_CONDITION_ (re-evaluation due: _REEVALUATION_DUE_DATE_)

The following table shows the procedures and pass criteria of the acceptance check.

<!-- Put rows that check that every target of the business impact has a counterpart in “Detailed impact list” without omission, and the success conditions in “Overview of the change request”. -->

| What to check | Check procedure   | Pass criterion   |
| ------------- | ----------------- | ---------------- |
| _CHECK_ITEM_  | _CHECK_PROCEDURE_ | _PASS_CRITERION_ |

## 6. Unresolved matters

The following table shows the open questions whose information is missing for the decision or response, and how they are handled until decided.

<!-- Write the owner with a Role code. Follow the rulebook for the conditions for copying to the project register. If nothing applies, delete the table and write “None”. -->

| Open question   | Missing information   | Impact on decisions and responses | Interim handling   | Decision deadline   | Owner        | Register item copied to |
| --------------- | --------------------- | --------------------------------- | ------------------ | ------------------- | ------------ | ----------------------- |
| _OPEN_QUESTION_ | _MISSING_INFORMATION_ | _DECISION_IMPACT_                 | _INTERIM_HANDLING_ | _DECISION_DEADLINE_ | _OWNER_ROLE_ | _REGISTER_ITEM_         |
