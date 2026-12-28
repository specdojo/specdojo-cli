---
specdojo:
  id: specdojo:cdfd-mermaid-sequence-rulebook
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
    source_hash: e4bd3e669197edadb9419e5f628b31585714fde42e04ee4b8baa5d16e9d2ad00
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (by Process Group and by Use Case, Sequence Diagram) Rulebook Using Mermaid

These are notation rules for representing the handovers of CDFDs by process group and CDFDs by use case in time order with `sequenceDiagram` of Mermaid. They are applied from `includes` of both main rulebooks. The [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] is authoritative for the distinction of concepts and the approach to emoji, edge labels, and legends; this document decides only the differences when they are applied to sequence diagrams. Keep the elements drawn as vertical lines, and the handling of occurrences and step numbers, consistent with “Position in the documentation and term definitions” and “Writing guidance” in the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]].

## 1. General policy

- Write `sequenceDiagram` at the beginning. Make the elements drawn as vertical lines participants, and write the handovers as arrows from the top in the order in which they occur. The top-to-bottom arrangement of the arrows shows the business order.
- Because participants in Mermaid have no node shapes, distinguish concepts only by the kinds of participants in “Participants and occurrences”.
- The including rulebook defines the guideline for division when it is hard to follow the handovers on one screen.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Check the code blocks by confirming that `npx specdojo-docs-lint mermaid` ends with exit code 0, and do not include this in the acceptance check of the business.

## 2. Position in the documentation and term definitions

- Follow “Position in the documentation and term definitions” in the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]] for the elements drawn as vertical lines (processes, external parties, delegation target groups, participating units, data stores, and occurrences), and the differences between CDFDs by process group and by use case.
- If the sentence of an occurrence is long, keep the original wording and break the line with `<br>`.
- Follow “Nodes and containers” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] for how to assign node IDs and display labels, and write the display label after `as`.

## 3. File naming and IDs

- This rulebook does not produce an independent deliverable; apply it to the Mermaid code blocks in `cdfd-<group>.md` and `cdfd-uc-<topic>.md`.
- Do not assign an independent document ID to a code block; trace it by the ID of the CDFD that contains it and the process IDs and area IDs. Between divided diagrams, connect the shared participants with the same name and ID, and do not assign handover IDs.
- Do not use `end` as the ID of a participant, because it is a reserved word in `sequenceDiagram` as well (the examples use `finish`).

## 4. Recommended frontmatter

Because this is a kata for notation, no table is placed. Make `rulebook` of the deliverable `specdojo:cdfd-rulebook` for a CDFD by process group and `specdojo:cdfd-uc-rulebook` for a CDFD by use case, and do not also list this notation. Do not apply this notation by itself.

## 5. Content requirements

Make the order of the code the same as in “Content requirements” in the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]], and declare `sequenceDiagram` at the beginning instead of the `classes` definition. Do not place `classDef`.

## 6. Writing guidance

### 6.1. Participants and occurrences

- Because participants are lined up from the left in the order in which they are declared, declare them with `participant` in the order in “Content requirements”.
- Assign the kinds of participants as follows with `participant ID@{ "type": "..." } as display label`. Do not use the way of writing that declares them with keywords such as `database`, because it causes a syntax error in Mermaid of the documentation site (12.3).

| Concept                                                  | Kind of participant                             | Display example                                                                               |
| -------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Process, participating unit, and delegation target group | Default (`participant`, with no kind specified) | `participant inventory as Inventory<br>P-05 to P-06`                                          |
| Start and end occurrences (by use case)                  | `boundary`                                      | `participant start@{ "type": "boundary" } as Inventory fell below the replenishment criteria` |
| Data store                                               | `database`                                      | `participant inventory_record@{ "type": "database" } as Inventory record`                     |
| Physical storage                                         | `collections`                                   | `participant display_shelf@{ "type": "collections" } as Display shelf`                        |
| External party                                           | `actor`                                         | `participant customer@{ "type": "actor" } as Customer`                                        |

- Make the display label of a process the process name, the process ID, and the main owner in parentheses (e.g. `as Determine order content<br>P-01-01 (Shop representative)`).
- Because participants in Mermaid cannot be made hexagons, make the start and end occurrences in a CDFD by use case participants of `boundary` (a symbol that shows the border of the range of the use case). This is because it is a kind not used for other concepts, and it can be the start point and end point of arrows in the same way as other participants. Do not represent an occurrence with a note or a default participant, because a note cannot be connected with arrows, and the default kind, which is the same as for participating units, cannot be distinguished by shape.
- Do not make a starting event in a CDFD by process group a participant; make it the arrow of a starting event in “Handover arrows”.

### 6.2. Handover arrows

- Write information with `->>` (solid line), goods with `-->>` (dotted line), and a starting event with `--)` (dotted line with an open arrowhead), from the giving side to the receiving side. Do not make returns and responses dotted lines either; if they are information, write them with `->>`. Add ⚡ at the beginning of the name of the arrow of a starting event, and tell it apart from the arrow of goods by the arrowhead and ⚡. Write an event that no party caused, such as the arrival of a date, with `--)` from the process it starts to itself (e.g. `month_end_check--)month_end_check: 1. ⚡ The last business day of the month has come`). When to use which is the same as in “Vertical lines and occurrences” in the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]].
- In a CDFD by process group, write the step number at the beginning of the label (do not use `autonumber`). How to number (including branches and merges of paths), and how to draw a path that ends normally with 0 items, are the same as in “Handover arrows” in the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]. In a CDFD by use case, do not add numbers; make the first arrow the “Start condition” from the start occurrence to the first participating unit, and the last arrow the outcome from the last participating unit to the end occurrence.
- Write the diagram of returns in exceptions in the same way; the start and end occurrences may be omitted according to the including rulebook.
- Do not use `loop`, `alt`, `opt`, `par`, `critical`, `break`, `rect`, and `box` (frames), `activate` and `+` and `-` on arrows (activations), `Note`, and `create` and `destroy`. This is because a CDFD draws only handovers.

Example by process group:

```mermaid
sequenceDiagram
  participant inventory_group as Inventory group<br>P-05 to P-06
  participant order_determination as Determine order content<br>P-01-01 (Shop representative)
  participant product_ledger@{ "type": "database" } as Product ledger

  inventory_group->>order_determination: 1. Replenishment request
  inventory_group--)order_determination: 2. ⚡ A replenishment request was received from the inventory group
  product_ledger->>order_determination: 3. Supplier and order unit
```

Example by use case:

```mermaid
sequenceDiagram
  participant start@{ "type": "boundary" } as Inventory fell below<br>the replenishment criteria
  participant inventory as Inventory<br>P-05 to P-06
  participant purchasing as Purchasing<br>P-01 to P-02
  participant inventory_record@{ "type": "database" } as Inventory record
  participant finish@{ "type": "boundary" } as Purchasing recorded<br>the received quantity

  start->>inventory: Start condition
  inventory_record->>inventory: Inventory quantity
  inventory->>purchasing: Replenishment request
  purchasing->>inventory_record: Received quantity
  purchasing->>finish: Result of recording the received quantity
```

### 6.3. Legend and readability

- Follow “Legend and readability” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] for the note directly after the diagram. In the common legend, write that the arrangement from the top in a `sequenceDiagram` represents the order, and the assignment of the kinds of participants and the kinds of arrows.
- Because a sequence diagram has no enclosures, do not write the kinds of enclosures in the note.
- When the flow of goods is not used, write “`->>` is the flow of information or execution requests. The flow of goods is out of scope in this diagram”.

### 6.4. Minimal styles for a clean appearance (optional)

Because `sequenceDiagram` has no `classDef`, do not add colors, and distinguish concepts by the kinds of participants and arrows. Do not apply the colors in “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] to Mermaid sequence diagrams. For emoji, follow “Emoji icons (optional)” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]], and add them to the display label after `as`.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                        | Reason                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Drawing a CDFD by process group or by use case with anything other than `sequenceDiagram`, representing an occurrence with a note or a default participant, or using frames, activations, or `autonumber` | Because the time order and the form of occurrences are no longer consistent between diagrams                               |
| In a CDFD by process group, making a starting event a participant or not adding step numbers to handovers. In a CDFD by use case, adding step numbers                                                     | Because the way each type of diagram represents the order and occurrences becomes inconsistent                             |
| Using the same kind of participant or the same kind of arrow for different concepts, or declaring participants with keywords (such as `database`)                                                         | Because concepts can no longer be distinguished by kind alone, or the diagram cannot be rendered in the documentation site |
| Making the internal processes of participating units and delegation target groups, or events for handover conditions, participants                                                                        | Because the boundaries of the handovers can no longer be traced                                                            |
