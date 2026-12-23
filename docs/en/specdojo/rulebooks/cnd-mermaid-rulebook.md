---
specdojo:
  id: specdojo:cnd-mermaid-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: specdojo:cnd-recipe
  sample: specdojo:cnd-sample
  template: specdojo:cnd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 877256fee23a37847a92f04feeabb528fa83f429fdce96bfa0895ee6764b8372
    date: "2026-12-24"
---

# C4 Container Diagram (CND) Rulebook Using Mermaid

These rules define the notation for representing a C4 container diagram with `flowchart` in Mermaid. Follow the [[specdojo:cnd-rulebook|C4 Container Diagram (CND) Rulebook]] for the naming, metadata, and content requirements of the document and for the selection of elements; the completed example is left to the corresponding sample.

## 1. General policy

- Place one target system in one diagram, and do not draw internal structures such as components and classes.
- Give priority to boundaries and connections that leave no room for different interpretations over the amount of detail in the diagram.
- Align the element names with Person, Container, Data Store, External Software System, and Relationship in the main rulebook.
- Check the validity of the syntax with `npm run lint:mermaid`, and handle the readability of the rendered result in “Verification and pre-approval check” of the main rulebook.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, revision and retirement, and carrying over unresolved matters.

## 2. Recommended frontmatter

This is a kata for notation, so no table is placed here. Make the `rulebook` of the deliverable follow the main rulebook (`specdojo:cnd-rulebook`), and do not also list this notation.

## 3. Mapping between C4 elements and Mermaid symbols

| C4 element               | Shape                                  | Display label                                                                                                                                                                                                        | Example                                                       |
| ------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Person                   | Rectangle `[]`                         | Write `👤` and a half-width space, followed by the business role or party in short Japanese (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) | `shop_rep["👤 Shop representative"]`                          |
| Container                | Rounded rectangle `()`                 | The container name. Write supplementary notes on the technology category or role in parentheses after `<br>`                                                                                                         | `sales_screen("Sales screen<br>(browser)")`                   |
| Data Store               | Cylinder `[(...)]`                     | The logical name of the records held. Not limited to DB products                                                                                                                                                     | `sales_store[("Sales record store")]`                         |
| External Software System | Rectangle `[]`                         | The general name of the external system. Do not add `👤`                                                                                                                                                             | `print_platform["Receipt printing platform"]`                 |
| System boundary          | `subgraph ... end`                     | The concrete name of the target system                                                                                                                                                                               | `subgraph boundary["Kinuya Sales Management System"]`         |
| Relationship             | Solid line `-->` or dotted line `-.->` | A short noun phrase or verb phrase. For a conditional relationship, add the condition in parentheses                                                                                                                 | `sales_screen -->\|"Request sales recording"\| sales_service` |

- Do not make the label of the boundary a generic name such as “Target system”. Follow the main rulebook for the selection of the elements placed inside the boundary.
- Make a node ID a short identifier without symbols or spaces, and do not vary the name of the same element within the diagram.

## 4. Rules for edges (relationships)

- Add a label to every edge. If it is long, you may break the line with `<br>`.
- Align the direction with the direction of the main request, use, or sending, and include the response in the same relationship.
- Use `-->` for relationships that always hold, and `-.->` for relationships that hold only at build time and for external dependencies needed only when a function is selected, and add the condition to the label in parentheses.
  - Good example: `site -.->|"Refer to documents to publish (at build time)"| document_store`
  - Bad example: `site -->|"Integration"| document_store`. It cannot be judged whether it is a permanent connection or only at build time.

## 5. Color coding

Color coding is recommended. When you apply it, use the following definitions as they are, and do not change the colors from diagram to diagram.

```mermaid
flowchart LR
  subgraph boundary["Kinuya Sales Management System"]
    sales_screen("Sales screen")
  end
  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class sales_screen system;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

- When you apply it, add `person` to each Person, `system` to each Container and Data Store inside the boundary, and `external` to each External Software System, and specify `style` for the boundary with the actual subgraph ID. Do not add them to only some of the nodes.
- Place a legend, for example, when the users of the diagram are not familiar with the C4 symbols, and use the same shapes and the definitions above.
- When you change the colors, revise at the same time the corresponding sample and the rulebooks of the other C4 notations that keep the same colors (`cxd-mermaid-rulebook`, `cpd-mermaid-rulebook`).

## 6. Prohibited content

| Prohibited content                                                                             | Reason                                                                         |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Physical table names, physical column names, full SQL statements                               | They exceed the level of detail of a container diagram                         |
| Details such as API endpoints, HTTP methods, and request JSON                                  | They are described in the interface specifications                             |
| Lists of implementation class and function names or internal modules                           | They are easily broken by changes                                              |
| Listing screen transitions or click procedures word for word                                   | It is easily broken by UI changes, and departs from the purpose of the diagram |
| Relationships without an arrow label, and drawing a conditional relationship with a solid line | The premises of the connection cannot be judged                                |
