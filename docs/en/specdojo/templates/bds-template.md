---
specdojo:
  id: specdojo:bds-template
  type: template
  status: draft
  rulebook: specdojo:bds-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: ui
      status: draft
      rulebook: specdojo:bds-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 43f71f6e0a84fa9df0fd80561245a4f23c517fb3940bc5f7071c2d5cf6fa457d
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Make the business document name identifiable by “target + viewpoint + level of detail”. Add `part_of` to the frontmatter only when there is an index it belongs to. -->

## 1. Overview

_TODO_: Based on the following overview, write in 1 to 3 sentences the target, period, and viewpoint that the business document shows, and what the readers can judge: _DELIVERABLE_OVERVIEW_

## 2. Readers and purpose of use

The following table shows, for each reader, the purpose for which the business document is used and what is judged from it.

<!-- Add a row for each reader. -->

| Reader        | Purpose of use   | What to judge from the business document |
| ------------- | ---------------- | ---------------------------------------- |
| _READER_ROLE_ | _PURPOSE_OF_USE_ | _READER_JUDGMENT_                        |

Out-of-scope uses: _OUT_OF_SCOPE_USE_AND_HANDOVER_

<!-- For out-of-scope uses, also write where they are handed over to. If there are none, write “None”. -->

## 3. Output timing and triggers

<!-- For the setting values of the trigger, refer to definition files or design documents, and do not copy them. -->

- Trigger: _OUTPUT_TRIGGER_
- Target period: _PERIOD_START_AND_END_ (time reference: _TIME_ZONE_)
- Missed outputs: _MISSED_OUTPUT_HANDLING_
- Re-output: _REOUTPUT_HANDLING_
- Manual output: _MANUAL_OUTPUT_POLICY_

## 4. Output format and delivery method

<!-- When a machine-readable format such as CSV is output, also write the character encoding, the header row, and the delimiter. -->

- Format: _OUTPUT_FORMAT_
- Unit and delivery method: _OUTPUT_UNIT_AND_DELIVERY_
- Who can view it: _AUDIENCE_RANGE_
- Retention period: _RETENTION_PERIOD_
- Body structure: _BODY_STRUCTURE_SOURCE_

<!-- For the body structure, write the rulebook that defines the structure of the output itself. If there is none, write that “Display items” in this document is the authoritative source. -->

## 5. Scope and source records

_TODO_: Write what is in scope and out of scope by period, target organization, status, and exclusion conditions. Also write whether cancellations and returns for correction are included, and the handling of records that the creator cannot refer to.

The following table shows, for each source record of the business document, its use and authoritative source, and the handling when the record is missing.

<!-- Add a row for each record. For a document that does not exist yet, use code notation instead of a link. -->

| Record        | Use          | Authoritative source     | Handling when missing     |
| ------------- | ------------ | ------------------------ | ------------------------- |
| _RECORD_NAME_ | _RECORD_USE_ | _RECORD_SOURCE_OF_TRUTH_ | _MISSING_RECORD_HANDLING_ |

## 6. Display items

The following table shows, for each item on the business document, its meaning and how to verify its value from the source records.

<!-- Make rows only for the items needed for the judgments. The category is, for example, “Heading”, “Line item”, “Aggregation”, or “Note”. For a business document that does not need categories, delete the whole column. -->

| No  | Category        | Item name   | Meaning and definition    | Source record | How to verify from the records |
| --- | --------------- | ----------- | ------------------------- | ------------- | ------------------------------ |
| 1   | _ITEM_CATEGORY_ | _ITEM_NAME_ | _ITEM_MEANING_AND_FORMAT_ | _RECORD_NAME_ | _VERIFICATION_METHOD_          |

_TODO_: If there are line items, write the sort order.

## 7. Aggregation and calculation rules

<!-- For a business document without calculations, delete the list and write “Not applicable” and the reason. When a ratio is given, write the denominator and the numerator. -->

- Assignment to periods: _PERIOD_ASSIGNMENT_RULE_
- Aggregation unit: _AGGREGATION_UNIT_
- _CALCULATED_ITEM_NAME_: _CALCULATION_FORMULA_
- Handling of duplicates: _DUPLICATE_HANDLING_
- Handling of fractions: _FRACTION_HANDLING_

## 8. Exceptions and cautions

The following table shows how the business document is handled in situations that differ from normal, and who does what afterward.

<!-- Delete the rows of situations that do not occur, and add rows for other situations that do (such as differences before and after closing). For the handling, write whether the business document is created and what is displayed. -->

| Situation                           | Handling of the business document | Next action                |
| ----------------------------------- | --------------------------------- | -------------------------- |
| 0 targets                           | _OUTPUT_AND_DISPLAY_RULE_         | _RESPONSE_ROLE_AND_ACTION_ |
| Missing or inconsistent records     | _OUTPUT_AND_DISPLAY_RULE_         | _RESPONSE_ROLE_AND_ACTION_ |
| Occasions that passed while stopped | _OUTPUT_AND_DISPLAY_RULE_         | _RESPONSE_ROLE_AND_ACTION_ |
| Re-output of the same period        | _OUTPUT_AND_DISPLAY_RULE_         | _RESPONSE_ROLE_AND_ACTION_ |
| Output failure                      | _OUTPUT_AND_DISPLAY_RULE_         | _RESPONSE_ROLE_AND_ACTION_ |

## 9. Notes / future issues

<!-- Add rows when there are references that have not been created, behavior that has not been confirmed, or unresolved matters. If there are none of these, delete the whole section. -->

| Item        | Matters not yet in place and their impact |
| ----------- | ----------------------------------------- |
| _OPEN_ITEM_ | _OPEN_ISSUE_IMPACT_AND_INTERIM_HANDLING_  |
