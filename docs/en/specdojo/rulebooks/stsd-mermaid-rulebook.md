---
specdojo:
  id: specdojo:stsd-mermaid-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:stsd-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: f77cfddbe37112b3571b07763e14d2c68e61c6bf47b00e68acecc83edd62c5d7
    date: "2026-12-24"
---

# STSD Status Transition Diagram Rulebook Using Mermaid

These notation rules are for describing the diagrams in the “Status transitions” section of an STSD consistently with `stateDiagram-v2` of Mermaid. In the same STSD, “Status list” is the authoritative source for the meanings of the statuses and the conditions that must hold, and the transition tables in “Status transitions” are the authoritative source for the details of each transition.

## 1. General policy

- Cover the status transitions of only one business target in one diagram.
- Compose status labels from the status name and value in the status list of the STSD, following the definition of “Display name”.
- Show the transition ID, the business event, and the condition in transition labels, and do not use implementation flags, functions, or screen pages.
- Show the overall picture of the transitions in the diagram, and do not embed the meanings of statuses or long explanations of conditions in it.

## 2. Term definitions

| Term         | Definition                                                                                                                                                                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Display name | The label shown in the diagram. When there is a value, make it the 2 lines `status name<br>value`, with line 1 exactly the same as the status name in the status list and line 2 exactly the same as the value in the status list. When the value is `-`, show only the status name |
| `state_id`   | The internal ID that refers to a status in the Mermaid code. Use it separately from the display name, and do not use it as a substitute for the displayed value                                                                                                                     |
| Alias        | A name used in the status name part of the display name that differs from the status name in the status list. It is not used in this rulebook                                                                                                                                       |

## 3. File naming and IDs

- Do not create a deliverable for this rulebook alone; apply it to the diagrams in the “Status transitions” section of `stsd-<term>.md`.
- Make status names Japanese noun phrases, and use the same notation as in the status list of the STSD (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]]).
- Follow “Status transitions” in the [[specdojo:stsd-rulebook|Status Definition (STSD) Rulebook]] for transition IDs, and use the same `T-<nn>` as in the transition table directly below the diagram in the same STSD.
- Write event names as short business terms, and conditions as facts that can be judged in the business.
- Declare each business status with `state "status name<br>value" as state_id` when it has a value in the status list, and with `state "status name" as state_id` when the value is `-`. This is not an alias. Make `state_id` match `[a-z][a-z0-9_]*`, which is only lowercase letters, digits, and underscores beginning with a lowercase letter, and make it unique within one Mermaid code block. For the displayed value, use the value in the status list as is, not `state_id`.
- When the diagram is split and the same status appears again in multiple diagrams, declare `state "display name" as state_id` in each diagram, and keep the same display name and the same `state_id`. Do not give it an alias or a different `state_id` in each split diagram.

## 4. Recommended frontmatter

This is a kata for notation, so no table is placed here. Make the `rulebook` of the deliverable follow the main rulebook (`specdojo:stsd-rulebook`), and do not add frontmatter fields of its own, because these notation rules are included in one section of the STSD. Use `rulebook`, `status`, `based_on`, and other fields of the STSD as they are.

## 5. Content requirements

| Element          | Required | Description                                                                |
| ---------------- | -------- | -------------------------------------------------------------------------- |
| Declaration      | Yes      | Begin the code block with `stateDiagram-v2`                                |
| Business status  | Yes      | Use the display name based on the status name and value in the status list |
| Transition label | Yes      | Write `T-<nn> event / condition`                                           |

The initial point is required for the STSD as a whole; follow “Splitting the diagram” for its placement when the diagram is split. For whether an end point is needed, how to handle continuing statuses, and what to write in “Scope of application” when the end point is omitted, follow “Status transitions” in the [[specdojo:stsd-rulebook|Status Definition (STSD) Rulebook]].

## 6. Writing guidance

### 6.1. Basic syntax

```mermaid
stateDiagram-v2
  state "Received<br>received" as received
  state "Sellable<br>sellable" as sellable
  state "Return pending<br>return-pending" as return_pending
  [*] --> received : T-01 Acceptance of received goods / Compared with the order content
  received --> sellable : T-02 Completion of the inspection / Quantity and quality pass
  received --> return_pending : T-03 Completion of the inspection / Quantity difference or poor quality
  sellable --> [*] : T-04 Completion of the sale / Handed over to the customer
```

- Align the beginning of the lines with 2 half-width spaces.
- Write the source and destination on the left of the colon, and the transition ID, event, and condition on the right.
- For a transition whose condition always holds, write `T-<nn> event / When the event occurs`, and do not omit the label.
- For a common transition (“Status transitions” in the [[specdojo:stsd-rulebook|Status Definition (STSD) Rulebook]]), draw an arrow for each source, and give all of them the same transition ID, event, and condition.

### 6.2. Branches and self-transitions

- When branching from the same status and event, draw an arrow from the same source to each destination, and write on each arrow a different transition ID, the same event, and mutually exclusive conditions in the form `T-<nn> event / condition`.
- Express a branch by the same event as multiple transitions leaving the same source, without placing a pseudostate. Only the business statuses in the status list and the initial and end points can be used as the source and destination.
- Do not use pseudostates that are not in the status list, such as `<<choice>>`, which expresses a branch. Write the basis for the branch decision in the condition of each transition and in the transition tables of “Status transitions”.
- Write a self-transition only when the record is updated or rechecked while the business status is kept.

In the following example, the value of “Under inspection” in the status list is `-`.

```mermaid
stateDiagram-v2
  state "Under inspection" as inspecting
  state "Sellable<br>sellable" as sellable
  state "Return pending<br>return-pending" as return_pending
  [*] --> inspecting : T-01 Start of the inspection / There is a target product
  inspecting --> sellable : T-02 Completion of the inspection / Quantity and quality pass
  inspecting --> return_pending : T-03 Completion of the inspection / Quantity difference or poor quality
```

### 6.3. Splitting the diagram

- Place all statuses at the same level, and do not use composite states that have a parent state and substates. When a hierarchy is needed, separate the targets that have statuses, and create a separate STSD for each target.
- Split the diagram within the same STSD when there are more than 15 business statuses, more than 20 transitions, or more than 6 incoming and outgoing transitions in total connected to one business status.
- Split by business phase, or into the normal path and the exception path. Use the same display name and the same `state_id` for the statuses shared by the split diagrams.
- Place the transition table of each diagram immediately below it. So that the target path can be identified before the diagram is read, write the range of transition IDs that each diagram covers before the diagram, and make it match the transition table directly below. Place the reason for the split and the shared statuses before the diagram too, and do not put explanations or another diagram between a diagram and its transition table.
- The diagram may be split even when its size is within the thresholds, but every transition must correspond to exactly one of the diagrams with no excess or omission, and the statuses that connect diagrams must be stated explicitly.
- Place the initial point in the diagram that covers the start transition of the life cycle. Write the start transition only once, in the corresponding diagram, and do not place an initial point in a diagram that continues from a shared status.
- Judge reachability, end statuses, and continuing statuses by connecting all the diagrams through the shared statuses. Even if a status has no outgoing transition in one diagram, do not regard it as a continuing status when it has one in another diagram.

### 6.4. Judging completion

- Every status in the status list appears in at least one diagram.
- All business statuses in the diagrams are in the status list, and their display names match the definition of “Display name”.
- An end status is a status that has an outgoing transition to the end point `[*]`.
- There is at least one initial point, and from each initial point, transitions can be followed to all end statuses and continuing statuses, on both the normal path and the exception path. No unreachable terminal remains.
- Each business status in the status list can be reached by following transitions from at least one initial point. No intermediate status that cannot be reached from an initial point remains, even if it is connected to an existing end status.
- Every transition has a transition ID, an event, and a condition, and corresponds one to one with the transition table directly below each diagram in “Status transitions”, with matching source and destination.
- The branch conditions do not overlap, and every transition can be judged in the business.

## 7. Prohibited content

| Prohibited content                                                                                                                      | Reason                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drawing movement between screen pages as a status transition                                                                            | -                                                                                                                                                  |
| Using implementation conditional expressions such as `if`, `&&`, and `null` in condition labels                                         | -                                                                                                                                                  |
| Making a status name only an enum value, a number, or a flag                                                                            | -                                                                                                                                                  |
| Adding a status that is not in the status list, or an arrow that is not in the transition tables of “Status transitions”                | Because the status list is the authoritative source for the meanings of the statuses, and the transition tables for the details of each transition |
| Using pseudostates that are not in the status list, such as `<<choice>>`, `<<fork>>`, and `<<join>>`                                    | Because only the business statuses in the status list and the initial and end points can be used as the source and destination                     |
| Using composite states, such as a `state` block that has a parent state and substates. Mixing targets that need a hierarchy in one STSD | -                                                                                                                                                  |
| Omitting the initial point from the STSD as a whole, or assigning the same `state_id` to different statuses within one code block       | -                                                                                                                                                  |
| Changing the display name or `state_id` of a status shared by split diagrams from diagram to diagram                                    | -                                                                                                                                                  |
| Copying the meanings of the statuses and the conditions that must hold into long notes in the diagram                                   | Because the status list is the authoritative source for the meanings of the statuses and the conditions that must hold                             |
