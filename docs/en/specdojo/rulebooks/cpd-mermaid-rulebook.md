---
specdojo:
  id: specdojo:cpd-mermaid-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: specdojo:cpd-recipe
  sample: specdojo:cpd-sample
  template: specdojo:cpd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 9d6215cbdd9deeb04e2b2a6bb57397e83593ab79e6dca889324317cd1592290a
    date: "2026-12-24"
---

# C4 Component Diagram Rulebook Using Mermaid

This document defines the notation for representing a C4 component diagram with `flowchart` in Mermaid. Follow the [[specdojo:cpd-rulebook|CPD Rulebook]] for the naming, metadata, and content requirements of the document and for the division into components; the completed example is left to the corresponding sample.

## 1. General policy

- Place one target container in one diagram, and do not draw implementation details such as classes and functions.
- Draw the main paths from which the responsibilities and dependency directions can be judged, rather than covering all calls.
- Align the element names with the Person, Component, stores, external dependencies, and relationships in the main rulebook.
- Check the validity of the syntax with `npm run lint:mermaid`; the legibility of the rendered result is covered in “Judging verification and agreement” in the main rulebook.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, revision and retirement, and carrying over unresolved matters.

## 2. Recommended frontmatter

This is a kata for notation, so no table is placed here. Make the `rulebook` of the deliverable follow the main rulebook (`specdojo:cpd-rulebook`), and do not also list this notation.

## 3. Mapping between C4 elements and Mermaid symbols

| C4 element                                        | Shape                  | Display label                                                                                                                                                                                                 | Example of expression                                             |
| ------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Person                                            | Rectangle `[]`         | Write the business role or party in short Japanese after `👤` and a half-width space (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) | `shop_rep["👤 Shop representative"]`                              |
| Component                                         | Rounded rectangle `()` | Component name. Write additional information on the responsibility in parentheses after `<br>`                                                                                                                | `checkout("Checkout processing<br>(assembles the sales result)")` |
| Data Store                                        | Cylinder `[(...)]`     | Logical name of the records kept. Not limited to DB products                                                                                                                                                  | `sales_store[("Sales record store")]`                             |
| Container or external system outside the boundary | Rectangle `[]`         | Name in the higher-level diagram. For another container, add the distinction in parentheses after `<br>`                                                                                                      | `sales_screen["Sales screen<br>(separate container)"]`            |
| Container boundary                                | `subgraph ... end`     | Name of the target container in the higher-level diagram                                                                                                                                                      | `subgraph boundary["Sales processing service"]`                   |
| Relationship                                      | Solid line `-->`       | Relationship ID and a short noun phrase or verb phrase                                                                                                                                                        | `checkout -->\|"REL-05 Save the sales result"\| storage`          |

- Inside the boundary, place only the main components and the stores that the higher-level diagram defines as inside the target container. Do not use a generic name such as “Target container” as the label of the boundary.
- Make node IDs short identifiers without symbols or spaces, and enclose display labels in `"..."`. Do not vary the name of the same element within a diagram.

## 4. Rules for edges (relationships)

- Give every edge a label, and place the relationship ID from the main rulebook at its beginning. When a label is long, you may break the line with `<br>`.
- Align the direction with the direction of the main dependency or request, and include the response in the same relationship. Do not use bidirectional arrows.
  - Good example: `checkout -->|"REL-07 Print request for the saved shop copy"| printing`
  - Bad example: `checkout <-->|"Processing"| common`. The dependency direction and the information handed over cannot be judged.

## 5. Color coding

Color coding is recommended. When you apply it, use the following definitions as they are, and do not change the color scheme from diagram to diagram.

```mermaid
flowchart LR
  subgraph boundary["Sales processing service"]
    checkout("Checkout processing")
  end
  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class checkout system;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

- When you apply it, give `person` to each Person, `system` to each Component and Data Store inside the boundary, and `external` to each container, store, and external system outside the boundary, and specify `style` for the actual subgraph ID of the boundary. Do not apply it to only some of the nodes.
- Place a legend in cases such as when the users of the diagram are not familiar with C4 symbols, and use the same shapes and the definitions above.
- When you change the color scheme, revise at the same time the corresponding sample and the rulebooks for the other C4 notations that share the color scheme (`cxd-mermaid-rulebook` and `cnd-mermaid-rulebook`).

## 6. Prohibited content

| Prohibited content                                                             | Reason                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Physical table names, physical column names, and full SQL statements           | They exceed the level of detail of a component diagram                                       |
| Details such as API endpoints, HTTP methods, and request JSON                  | They are described in the interface specifications                                           |
| Implementation class and function names, and lists of files in the source code | They are vulnerable to change, and their level of detail is too fine                         |
| Relationships without a label or relationship ID, and bidirectional arrows     | The dependency direction and the correspondence with the relationship table cannot be judged |
| A large number of arrows intended to cover all dependencies                    | The main paths become illegible (split the diagram)                                          |
