---
specdojo:
  id: specdojo:cdfd-d2-sequence-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: d3d1b98e38f0803997ffd547b4783131a4942d9783470e3644c34f096ec8c1b2
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (by Process Group and by Use Case, Sequence Diagram) Rulebook Using D2

These are notation rules for representing the handovers of CDFDs by process group and CDFDs by use case in time order with `shape: sequence_diagram` of D2. They are applied from `includes` of both main rulebooks. The [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] is authoritative for the approach to shapes, emoji, edge labels, and legends, and for “Rules for colors and lines”; this document decides only the differences when they are applied to sequence diagrams, and the differences between the 2 types of diagrams.

## 1. General policy

- Write `shape: sequence_diagram` at the beginning, and do not write `direction`. Draw the elements in “Elements drawn as vertical lines” as the vertical lines, and write the handovers as arrows from the top in the order in which they occur. The top-to-bottom arrangement of the arrows shows the business order.
- Distinguish the shape and color of the vertical lines, and the thickness, dotted lines, and color of the lines, with the classes in “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]].
- The including rulebook defines the guideline for division when it is hard to follow the handovers on one screen.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Check the code blocks by confirming that `npx specdojo-docs-lint d2` ends with exit code 0, and do not include this in the acceptance check of the business.

## 2. Position in the documentation and term definitions

The 2 types of diagrams differ in the elements drawn as vertical lines, as follows. Follow “Writing guidance” for the differences in the handling of occurrences and step numbers.

| Type of diagram  | Elements drawn as vertical lines                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| By process group | Processes (with the owner added to the heading), external parties, delegation target groups, and data stores and physical storage        |
| By use case      | Participating units (such as the representatives of process groups), data stores and physical storage, and the start and end occurrences |

- **Participating unit**: A participant in the use case defined by the including rulebook (such as the representative of a process group).
- **Delegation target group**: In a CDFD by process group, another group that is the counterpart of a handover.
- **Occurrence**: A short sentence by which it can be judged that something occurred, such as “... fell below ...” or “... recorded ...”.
- Follow “How to assign node IDs and display labels” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] for how to assign node IDs and display labels.

## 3. File naming and IDs

- This rulebook does not produce an independent deliverable; apply it to the D2 code blocks (` ```d2 `) in `cdfd-<group>.md` and `cdfd-uc-<topic>.md`.
- Do not assign an independent document ID to a code block; trace it by the ID of the CDFD that contains it and the process IDs and area IDs. Between divided diagrams, connect the shared vertical lines with the same name and ID, and do not assign handover IDs.
- Follow “File naming and IDs” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] for class names.

## 4. Recommended frontmatter

Because this is a kata for notation, no table is placed. Make `rulebook` of the deliverable `specdojo:cdfd-rulebook` for a CDFD by process group and `specdojo:cdfd-uc-rulebook` for a CDFD by use case, and do not also list this notation. Do not apply this notation by itself.

## 5. Content requirements

Take the order in the following table as the basis for the code. The vertical lines are lined up from the left in the order in which they are declared.

| Order | Category                        | Required    | Content                                                                                                                                                                                                                                                 |
| ----- | ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Shape of the diagram            | Yes         | `shape: sequence_diagram`                                                                                                                                                                                                                               |
| 2     | `classes` definition            | Yes         | The classes of the vertical lines and lines used. Do not place the class of a container (`area`) or a legend                                                                                                                                            |
| 3     | Vertical lines at the left end  | Conditional | By process group, the external parties and delegation target groups that are sources of input; by use case, the start occurrence                                                                                                                        |
| 4     | Main vertical lines             | Yes         | By process group, declare the processes in the order in which they first appear in the steps; by use case, declare the participating units in the order in which the normal flow passes through them                                                    |
| 5     | Data store                      | Conditional | Only the data stores and physical storage that are read or updated                                                                                                                                                                                      |
| 6     | Vertical lines at the right end | Conditional | By process group, the external parties and delegation target groups that only receive output; by use case, the end occurrence                                                                                                                           |
| 7     | Handovers                       | Yes         | Write labeled edges from the top in the order in which they occur, and add one line class to each edge                                                                                                                                                  |
| 8     | Note directly after the diagram | Yes         | A reference to the common legend (a statement that the default legend is followed if there is none), the line types used, the omissions, and the shared vertical lines. When paths branch in a CDFD by process group, the range of numbers of each path |

Place external parties and delegation target groups that are both a source of input and a destination of output at the left end.

## 6. Writing guidance

### 6.1. Vertical lines and occurrences

- Make the heading of the vertical line of a process the process name, the process ID, and the main owner in parentheses, and add an emoji at the beginning only when the common legend adopts emoji (e.g. `"🧮 Determine order content\nP-01-01 (Shop representative)"`). Because the sequence diagrams of D2 do not display the name of a span (activation), represent a process by the heading of a vertical line rather than by a span.
- For participating units and delegation target groups, do not draw the internal processes; make each one vertical line. For a delegation target group, use a display label that adds “group” to the group name and gives the range of area IDs (e.g. `"Inventory group\nP-05 to P-06"`), and the class of the group.
- Do not reword the sentence of an occurrence from the wording in the tables of the CDFD overview and the process areas. If it is long as the heading of a vertical line, keep the original wording and break the line with `\n`.
- In a CDFD by process group, do not make a starting event a vertical line. Draw an `event_flow` dotted line from the party that caused the event (an external party, a delegation target, or the process just before) to the process it starts, and make its name `"<number>. ⚡ <sentence of the occurrence>"`. Draw the information and goods handed over along with the starting event as separate lines to the process it starts. When one event is divided into multiple events depending on a condition, draw a dotted line to the process it starts for each of the divided events.
- For an event that no party caused, such as the arrival of a date, draw an `event_flow` dotted line from the process it starts to itself (e.g. `month_end_check -> month_end_check: "1. ⚡ The last business day of the month has come" { class: event_flow }`). Do not create a vertical line of an external party, data store, or calendar as the party that caused it. When the party that caused it is in the diagram, such as a mechanism that announces the time, draw the line from it.
- In a CDFD by use case, add `class: event` to the start and end occurrences to make them hexagonal vertical lines. Do not represent an occurrence with a note (an annotation added to a vertical line), because a note does not become a hexagon. Do not place events for handover conditions; represent the information and goods handed over with the labels of the lines.

### 6.2. Handover arrows

- Write returns with `->` from the giving side to the receiving side as well, not with `a <- b`. This is because the order of the vertical lines is decided by the order of declaration, and the layout control with `a <- b` described in “Edges” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] is not needed. Do not use transparent lines for layout control either.
- In a CDFD by process group, add a step number at the beginning of the handover label (`"1. Replenishment request"`). Number from 1 in each diagram, one by one in the order in which the handovers occur. Also count reads and updates of data stores and the dotted lines of starting events. So that they can be compared with the original table, draw the original handovers one by one, and do not combine lines in the same direction. When paths branch on a condition, number continuously up to the branch, and after the branch put each path together and give continuing numbers beginning with the path written first.
- After branched paths merge, number from the one after the largest number before the merge, and do not redraw the handovers after the merge for each path. In the note directly after the diagram, write the ranges that are common, for each path, and after the merge (e.g. “1 to 3 are common, 4 to 6 are the accepted goods path, 7 to 8 are the return path, and 9 to 10 are after the merge”).
- Also treat a path on which a required process ends normally with 0 items as one of the paths branched by a condition. When the fact that there are 0 items is passed to a subsequent process or kept in a data store, make that handover (e.g. “No targets”) the last line; when nothing is passed or kept, do not add a line. In the note directly after the diagram, write the numbers passed through and that it ends normally (e.g. “With 1 or more items, it goes through 1 to 6; with 0 items, it goes through 1 to 5 and 7, keeps that there are no targets in 7, and ends normally”).
- In a CDFD by use case, do not add step numbers, so that the arrangement and the numbers do not become inconsistent. Make the first arrow the “Start condition” from the start occurrence to the first participating unit (`event_flow`), and the last arrow the outcome from the last participating unit to the end occurrence. Write the diagram of returns in exceptions in the same way; the start and end occurrences may be omitted according to the including rulebook.
- Do not use groups (frames) and spans (activations). This is because a CDFD draws only handovers.

The following 2 examples omit the colors of `classes`. In actual diagrams, add the colors in “Rules for colors and lines”.

Example by process group:

```d2
shape: sequence_diagram
classes: {
  process_inventory: {
    shape: rectangle
    style.border-radius: 8
  }
  process_purchasing: {
    shape: rectangle
    style.border-radius: 8
  }
  store_master: {
    shape: cylinder
  }
  flow_inventory: {
    style.stroke-width: 2
  }
  read_flow: {
    style.stroke-width: 1
  }
  event_flow: {
    style: {
      stroke-width: 2
      stroke-dash: 5
    }
  }
}
inventory_group: "Inventory group\nP-05 to P-06" { class: process_inventory }
order_determination: "Determine order content\nP-01-01 (Shop representative)" { class: process_purchasing }
product_master: "Product ledger" { class: store_master }

inventory_group -> order_determination: "1. Replenishment request" { class: flow_inventory }
inventory_group -> order_determination: "2. ⚡ A replenishment request was received from the inventory group" { class: event_flow }
product_master -> order_determination: "3. Supplier and order unit" { class: read_flow }
```

Example by use case:

```d2
shape: sequence_diagram
classes: {
  process_inventory: {
    shape: rectangle
    style.border-radius: 8
  }
  process_purchasing: {
    shape: rectangle
    style.border-radius: 8
  }
  event: {
    shape: hexagon
  }
  store_transaction: {
    shape: cylinder
  }
  flow_inventory: {
    style.stroke-width: 2
  }
  flow_purchasing: {
    style.stroke-width: 2
  }
  read_flow: {
    style.stroke-width: 1
  }
  event_flow: {
    style: {
      stroke-width: 2
      stroke-dash: 5
    }
  }
}
start: "Inventory fell below\nthe replenishment criteria" { class: event }
inventory: "Inventory\nP-05 to P-06" { class: process_inventory }
purchasing: "Purchasing\nP-01 to P-02" { class: process_purchasing }
inventory_record: "Inventory record" { class: store_transaction }
end: "Purchasing recorded\nthe received quantity" { class: event }

start -> inventory: "Start condition" { class: event_flow }
inventory_record -> inventory: "Inventory quantity" { class: read_flow }
inventory -> purchasing: "Replenishment request" { class: flow_inventory }
purchasing -> inventory_record: "Received quantity" { class: flow_purchasing }
purchasing -> end: "Result of recording the received quantity" { class: flow_purchasing }
```

### 6.3. Legend and readability

- Follow “Legend and readability” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] for the note directly after the diagram, where the legend is placed, and how to write it when the flow of goods is not used. In the common legend, also write that the arrangement from the top in a `sequence_diagram` represents the order, and that a dotted line with ⚡ in a CDFD by process group represents a starting event.
- In a handover between vertical lines that are far apart, the name of the line may overlap the vertical lines in between. Because D2 hides the vertical lines under the name, this is allowed as long as the name can be read; do not break the order in “Content requirements”.

## 7. Prohibited content

| Prohibited content                                                                         | Reason                                                                                                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Drawing a CDFD by process group or by use case with anything other than `sequence_diagram` | Because how to read the time order is no longer consistent between diagrams                             |
| Violating the rules in “Vertical lines and occurrences”                                    | Because the party that caused an occurrence and the boundaries of the handovers can no longer be traced |
| Violating the rules in “Handover arrows”                                                   | Because who hands over what, and in what order, is misread                                              |
