---
specdojo:
  id: specdojo:stsd-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:stsd-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 9c752ee32064151b20aaef051262bfb512d93ac75d7394f7630975e41031a490
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_TODO_: Based on `_DELIVERABLE_OVERVIEW_`, show in 1 to 2 lines what the document defines the statuses and transitions of.

## 1. Purpose

_TODO_: Describe in 1 to 3 sentences what about the target is managed by status, and which business decisions are made by that status.

## 2. Scope of application

- Target: _TODO_: Show the one business target that has statuses.
- Range of business: _TODO_: Show the start of the business that causes status changes and the boundary with what is out of scope.
- End state: _TODO_: Show the end state in the business. When no end point is placed, also show the statuses whose management continues and the reason, and the continuing statuses that have no outgoing transition.

<!-- The current state is the default scope, so omit the scope. Only when the document exists alongside a TO-BE document for the same target, add the item “Scope: AS-IS / TO-BE” and separate the documents. -->

<!-- When there is only one status, also write the basis for there being no status change. -->

## 3. Determining the status

- Authoritative source of the status: _TODO_: Show where the authoritative source for checking the current status is managed. When histories and aggregated records are also used, distinguish the authoritative source from derived artifacts.
- Unique determination: _TODO_: Show the rules that determine the current status uniquely. When they apply, write the order of replaying events and the initial value, the derivation conditions and the triggers for reassessment, and the priority when conditions that must hold overlap, and refer to the status list for the conditions specific to each status.
- Handling of compatibility: _TODO_: Show how old status values, old events, and unset or missing records are read or migrated. Distinguish the reinterpretation of past records from the transitions issued now, and when no handling of compatibility is needed, state so explicitly.

## 4. Status list

| Value                  | Status name          | Common name           | Meaning                 | Condition that must hold  | Where it is managed           |
| ---------------------- | -------------------- | --------------------- | ----------------------- | ------------------------- | ----------------------------- |
| `_INITIAL_STATE_CODE_` | _INITIAL_STATE_NAME_ | _INITIAL_COMMON_NAME_ | _INITIAL_STATE_MEANING_ | _INITIAL_ENTRY_CONDITION_ | _INITIAL_MANAGEMENT_LOCATION_ |
| `_NEXT_STATE_CODE_`    | _NEXT_STATE_NAME_    | _NEXT_COMMON_NAME_    | _NEXT_STATE_MEANING_    | _NEXT_ENTRY_CONDITION_    | _NEXT_MANAGEMENT_LOCATION_    |

<!-- Add or remove rows to match the statuses of the target. Make each value lower-kebab-case, and unique within the document except for `-`. Use `-` when the status has no code, and when there is no common name. Make the status names exactly the same as in the diagrams and tables of the status transitions. -->

## 5. Status transitions

<!-- Place all statuses of the status list in the diagram. Do not leave business statuses that exist only in the diagram or pseudostates such as ＜＜choice＞＞, and show a branch as multiple arrows from the same source. Write every transition in the form `T-01 event / condition` (transition ID, event, and condition), and when it is unconditional, make the condition `When the event occurs`. -->

<!-- When there are more than 15 business statuses, more than 20 transitions, or more than 6 incoming and outgoing transitions in total for one status, split the diagram by business phase or into the normal path and the exception path. Write the reason for the split, the range of transition IDs that each diagram covers, and the shared statuses before the diagrams. Keep the display name and `state_id` of the shared statuses the same, and make it possible to judge reachability by connecting all the diagrams. Repeat a diagram and the table directly below it as a pair, and do not put explanations or another diagram between them. -->

<!-- Use the status name and value of the status list for the display name; when the value is `-`, remove `<br>` and the value, and use only the status name. Make `state_id` (`initial_state` and `next_state` in this template) lowercase letters, digits, and underscores beginning with a lowercase letter, and do not use it as a substitute for the displayed value. When there is no business event and condition that close the life cycle, delete the transition to the end point and the corresponding table row. Place the initial point only in the diagram that covers the start transition. -->

<!-- In the transition table, write every transition of the diagram directly above, one row each. Even when the diagram is split, use transition IDs that are unique in the whole document, and leave no duplicates or omissions. Write `Start` for the initial point and `End` for the end point. In the notes, enter matters such as the decision maker, the evidence, and the handling of exceptions, and do not write explanations that repeat the diagrams and tables. Gather common conditions before the diagram together with the transition IDs they apply to, and refer to them from the table. -->

```mermaid
stateDiagram-v2
  state "_INITIAL_STATE_NAME_<br>_INITIAL_STATE_CODE_" as initial_state
  state "_NEXT_STATE_NAME_<br>_NEXT_STATE_CODE_" as next_state
  [*] --> initial_state : T-01 _INITIAL_EVENT_ / _INITIAL_CONDITION_
  initial_state --> next_state : T-02 _EVENT_ / _CONDITION_
  next_state --> [*] : T-03 _END_EVENT_ / _END_CONDITION_
```

| Transition ID | Source               | Destination          | Event           | Condition           | Notes          |
| ------------- | -------------------- | -------------------- | --------------- | ------------------- | -------------- |
| `T-01`        | Start                | _INITIAL_STATE_NAME_ | _INITIAL_EVENT_ | _INITIAL_CONDITION_ | _INITIAL_NOTE_ |
| `T-02`        | _INITIAL_STATE_NAME_ | _NEXT_STATE_NAME_    | _EVENT_         | _CONDITION_         | _NOTE_         |
| `T-03`        | _NEXT_STATE_NAME_    | End                  | _END_EVENT_     | _END_CONDITION_     | _END_NOTE_     |

<!-- Add the following section only when there are unresolved matters. If there are none, delete the whole section.

## 6. Unresolved matters

| Open question                                  | Affected status or transition | Handling until it is decided |
| ---------------------------------------------- | ----------------------------- | ---------------------------- |
| _TODO_: / _UNDECIDED_: / _ASSUMPTION_: _ISSUE_ | _STATE_OR_TRANSITION_         | _INTERIM_HANDLING_           |

-->
