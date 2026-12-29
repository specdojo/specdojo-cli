---
specdojo:
  id: specdojo:imp-interface-template
  type: template
  status: draft
  rulebook: specdojo:imp-interface-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:imp-interface-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 04b49ff5e040abd01402fb5e23b66594df16163cda1a98bf9b51785fa2b16fff
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

## 1. Purpose and scope of application

<!-- Write the ID of the change request as `PJR-XXXX`. Without a ticket, write the ID of the document used as the basis. Also write the basis in `based_on`. -->

_TODO_: Based on the following overview, write what this document decides, with the target change request: _DELIVERABLE_OVERVIEW_

- Interfaces in scope: _TARGET_INTERFACES_
- Interfaces out of scope: _OUT_OF_SCOPE_INTERFACES_AND_REASONS_
- Matters this document does not decide: _MATTERS_NOT_DECIDED_
- Target period: _TARGET_PERIOD_

<!-- “Target period” runs from the start date to the date on which the acceptance check by the integration partners is completed. -->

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

The degree of impact is assessed from the 3 viewpoints of contract compatibility, failure propagation, and coordination with integration partners, with the following conditions. For each viewpoint, look in the order of high, medium, and low, and the first one that applies is the assessment. For failure propagation, both a stop of the integration and missing or incorrect values are investigated, and the more serious one is used for the assessment.

<!-- Replace `_TARGET_BUSINESS_` with the name of the business operation that must not be stopped or misled by a stop or error of the interface. The switchover day is the day on which integration starts with the new interface. -->

| Evaluation viewpoint                   | High                                                                                                                                                                 | Medium                                                                                                                                                                                                                                    | Low                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Contract compatibility                 | Existing sending and receiving fails, or the meaning of an existing field changes, and correct integration cannot be continued without modification                  | The contract (fields, format, conditions, way of calling, and way of receiving the result) changes, but existing sending and receiving can be continued without modification, for example because optional fields or conditions are added | The contract does not change. This includes cases in which only the values or the number of rows of the data passed change |
| Failure propagation                    | When the integration stops, _TARGET_BUSINESS_ stops, or continues with missing or incorrect values                                                                   | _TARGET_BUSINESS_ is affected, but whether the integration stops or values are missing or incorrect, it can be continued with correct values through an alternative procedure                                                             | Neither a stop of the integration nor missing or incorrect values affect the business operation                            |
| Coordination with integration partners | The new integration cannot be started on the switchover day unless the modification by the integration partner (a change of the program or the contract) is finished | The integration partner has work to do, but a setting change, a phased introduction, or an additional check procedure is enough, or the modification can be left until after the switchover day                                           | The integration partner has no work to do                                                                                  |

Aggregation rule: The highest of the assessments by viewpoint is the degree of impact of the interface. The counts are totaled from the rows of “Detailed impact list” with the same rule.

The following table shows the count and the priority response for each degree of impact.

<!-- Write `Needed` or `Not needed` in “Priority response”. -->

| Degree of impact | Count   | Main affected interfaces | Priority response   |
| ---------------- | ------- | ------------------------ | ------------------- |
| High             | _COUNT_ | _MAIN_TARGETS_           | _PRIORITY_RESPONSE_ |
| Medium           | _COUNT_ | _MAIN_TARGETS_           | _PRIORITY_RESPONSE_ |
| Low              | _COUNT_ | _MAIN_TARGETS_           | _PRIORITY_RESPONSE_ |

## 4. Detailed impact list

The following table shows the need for change, the degree of impact, the response, and the basis for the decision for each interface.

<!-- One row per interface. “Need for change” is `Needed` / `Not needed`, “Degree of impact” is `High` / `Medium` / `Low`, and “Response” is `Implement` / `Alternative` / `Defer`. In “Basis for the decision”, write the reason for the need for change, and the result of applying the scale to the facts for each viewpoint. In “Notes”, write constraints, premises, and the IDs of the affected deliverables. -->

| Affected interface | Need for change | Degree of impact | Response          | Basis for the decision | Notes   |
| ------------------ | --------------- | ---------------- | ----------------- | ---------------------- | ------- |
| _TARGET_INTERFACE_ | _CHANGE_NEED_   | _IMPACT_LEVEL_   | _RESPONSE_POLICY_ | _DECISION_BASIS_       | _NOTES_ |

## 5. Response

The following table shows the response items and the parties to coordinate with in descending order of the degree of impact, with the premises for starting and the done criteria.

<!-- Write the owner with a Role code, and the party to coordinate with by the organization or system name of the integration partner. Write the done criteria as a state from which achievement can be judged, such as passing the compatibility test or the acceptance check by the partner. -->

| Degree of impact | Response item   | Due date   | Owner        | Party to coordinate with | Premises   | Done criteria   |
| ---------------- | --------------- | ---------- | ------------ | ------------------------ | ---------- | --------------- |
| _IMPACT_LEVEL_   | _RESPONSE_ITEM_ | _DUE_DATE_ | _OWNER_ROLE_ | _COORDINATION_PARTY_     | _PREMISES_ | _DONE_CRITERIA_ |

<!-- Add a line for each deferral or alternative. If there is none, delete the following line. -->

- Deferral or alternative for _TARGET_INTERFACE_: _REEVALUATION_CONDITION_ (re-evaluation due: _REEVALUATION_DUE_DATE_)

## 6. Unresolved matters

The following table shows the open questions whose information is missing for the decision or response, and how they are handled until decided.

<!-- Write the owner with a Role code. Follow the rulebook for the conditions for copying to the project register. If nothing applies, delete the table and write “None”. -->

| Open question   | Missing information   | Impact on decisions and responses | Interim handling   | Decision deadline   | Owner        | Register item copied to |
| --------------- | --------------------- | --------------------------------- | ------------------ | ------------------- | ------------ | ----------------------- |
| _OPEN_QUESTION_ | _MISSING_INFORMATION_ | _DECISION_IMPACT_                 | _INTERIM_HANDLING_ | _DECISION_DEADLINE_ | _OWNER_ROLE_ | _REGISTER_ITEM_         |
