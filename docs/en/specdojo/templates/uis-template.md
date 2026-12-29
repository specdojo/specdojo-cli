---
specdojo:
  id: specdojo:uis-template
  type: template
  status: draft
  rulebook: specdojo:uis-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: ui
      status: draft
      rulebook: specdojo:uis-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 3e3ce0f1ab185927a1f88a54d92f9144bf71fbe09ef9c32753556383e5070bf4
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Make the H1 the screen name. Add `part_of` to the frontmatter only when there is a screen index it belongs to. -->

## 1. Overview

_TODO_: Based on the following overview, write in 1 to 2 sentences in which situation of which business operations the screen is used, and who completes what with it: _DELIVERABLE_OVERVIEW_

### 1.1. Usage environment and scope

<!-- If no supplement is needed, delete this whole subsection. -->

- Usage environment: _USAGE_ENVIRONMENT_
- Scope and what is out of scope: _SCREEN_SCOPE_AND_EXCLUSIONS_

## 2. Target users / purpose of use

The following table shows, for each business role, the usage situation and purpose, and the operations allowed.

<!-- Add a row for each role. -->

| Target user | Usage situation and purpose   | Operations allowed   |
| ----------- | ----------------------------- | -------------------- |
| _USER_ROLE_ | _USAGE_SITUATION_AND_PURPOSE_ | _ALLOWED_OPERATIONS_ |

## 3. Display items

The following table shows, for each item displayed on the screen, its meaning, whether it can be edited, and the conditions that determine its value.

<!-- The type is, for example, “Identification”, “Input”, “List”, “Aggregation”, or “State”. Write the unit for amounts and quantities. Also write the display when the value is empty, has not been obtained, or is being processed. Place the permitted range of input in “Validation”. -->

| Item name   | Type        | What is displayed       | Editable        | Initial value, display conditions, and triggers for updates |
| ----------- | ----------- | ----------------------- | --------------- | ----------------------------------------------------------- |
| _ITEM_NAME_ | _ITEM_TYPE_ | _ITEM_MEANING_AND_UNIT_ | _ITEM_EDITABLE_ | _INITIAL_VALUE_DISPLAY_CONDITION_AND_UPDATE_TRIGGER_        |

_TODO_: If there are calculated items, write the meaning of the calculation, or the higher-level rule to refer to.

## 4. Operations

### 4.1. States and whether operations are possible

The following table shows, for each state of the screen, the possible operations and the condition for leaving the state.

<!-- For a screen where the possible operations do not change by state, delete this whole subsection. -->

| State          | Possible operations   | Condition for leaving the state |
| -------------- | --------------------- | ------------------------------- |
| _SCREEN_STATE_ | _POSSIBLE_OPERATIONS_ | _STATE_EXIT_CONDITION_          |

### 4.2. Preconditions and results of each operation

The following table shows, for each operation, the condition under which it can be executed and its business result.

| Operation name   | Target             | Preconditions            | Result             |
| ---------------- | ------------------ | ------------------------ | ------------------ |
| _OPERATION_NAME_ | _OPERATION_TARGET_ | _OPERATION_PRECONDITION_ | _OPERATION_RESULT_ |

_TODO_: For operations that involve an update, write when it is finalized, the handling of operating again during processing, and the conditions under which it can be executed again after a failure and when the result is unknown.

## 5. Transitions

The following table shows, for each entry to, exit from, and return to the screen, the trigger and condition, and the information handed over.

<!-- For a confirmation dialog, make rows for both confirming and canceling. Also write whether the input is kept or discarded when going back or canceling. If no information is handed over, write “None”. Use code notation for a destination that has not been created. If there is no movement between screens, delete the table and write so. -->

| Transition name   | Trigger              | Source          | Destination          | Condition              | Information handed over and handling of input |
| ----------------- | -------------------- | --------------- | -------------------- | ---------------------- | --------------------------------------------- |
| _TRANSITION_NAME_ | _TRANSITION_TRIGGER_ | _SOURCE_SCREEN_ | _DESTINATION_SCREEN_ | _TRANSITION_CONDITION_ | _HANDED_OVER_INFORMATION_AND_INPUT_HANDLING_  |

## 6. Validation

The following table shows, for each condition on input, when it is judged and the error when it is violated.

<!-- For a screen without input, delete the whole section and renumber the following ones. Place the states and recovery after a violation in the section on errors. -->

| Target              | Requirement level         | Condition                     | When it is judged | Corresponding error |
| ------------------- | ------------------------- | ----------------------------- | ----------------- | ------------------- |
| _VALIDATION_TARGET_ | _INPUT_REQUIREMENT_LEVEL_ | _FORMAT_RANGE_OR_CORRELATION_ | _JUDGMENT_TIMING_ | _ERROR_NAME_        |

## 7. Error display and the user's next action

The following table shows, for each error, the key points of the display, the handling of the state, and the user's recovery operation.

<!-- In addition to invalid input, make rows for the events that occur on this screen, such as an empty list, insufficient permission, a communication failure, and an unknown result of an update. For an update whose result is unknown, use a procedure that checks the result before executing it again. -->

| Error event  | Condition for occurrence | Key points of the display | Handling of the state    | The user's next action          |
| ------------ | ------------------------ | ------------------------- | ------------------------ | ------------------------------- |
| _ERROR_NAME_ | _ERROR_CONDITION_        | _ERROR_DISPLAY_POINTS_    | _KEPT_AND_UPDATED_STATE_ | _RECOVERY_OPERATION_AND_RESULT_ |

## 8. Notes / future issues

<!-- If there are neither extensions outside the scope nor unresolved matters, delete the whole section. Mark unresolved matters with `_UNDECIDED_` and provisional content with `_ASSUMPTION_`. -->

- _FUTURE_EXTENSION_OR_OPEN_ITEM_: _OPEN_ISSUE_AND_IMPACT_
