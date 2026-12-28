---
specdojo:
  id: specdojo:cxd-mermaid-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: da4cb90ab37937fe19b2e050715c49ad7366095c1cb193a0e260e51bcab5055d
    date: "2026-12-28"
---

# C4 Context Diagram Rulebook Using Mermaid

This document defines the notation for drawing a C4 context diagram with the `flowchart` syntax of Mermaid. Follow the [[specdojo:cxd-rulebook|C4 Context Diagram (CXD) Rulebook]] for the selection of elements and the demarcation of responsibilities.

## 1. General policy

- Use `flowchart LR` in the style of a C4 context diagram, and draw only the relationships with the outside of the system boundary. Do not include the internal structure or implementation details.
- Give priority to an interpretation that everyone shares (agreement) over accuracy (excessive detail).
- Place only one target system in one diagram. Use separate diagrams for multiple targets.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Follow the maintenance rules in the [[specdojo:cxd-rulebook|C4 Context Diagram (CXD) Rulebook]] for checking the syntax.

## 2. Recommended frontmatter

This is a kata for notation, so no table is placed here. Make the `rulebook` of the deliverable follow the main rulebook (`specdojo:cxd-rulebook`), and do not also list this notation.

## 3. Mapping between C4 elements and Mermaid symbols

| C4 element                                  | Shape and notation                                                                                                                                                                                                          | Class      | Color (recommended)                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------- |
| Person (people / roles)                     | Rectangle `[]`. Write `👤` and a half-width space, followed by the business role in short Japanese (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) | `person`   | Warm colors                         |
| Software System (target system)             | Rounded rectangle `()`. System name, plus a short supplementary note if necessary                                                                                                                                           | `system`   | Cool colors (leading role)          |
| External Software System (external systems) | Rectangle `[]`. Represent it with the common name of the external system. Do not add `👤`                                                                                                                                   | `external` | Achromatic colors (supporting role) |
| System Boundary                             | `subgraph boundary["..."] ... end`                                                                                                                                                                                          | `style`    | Dashed frame, no fill               |

- Inside the boundary, place only one node, the target system.
- Use `<br>` for line breaks in display labels, and prevent them from becoming long.
- Colors are not required, but so that people, the target system, and external systems can be distinguished at a glance, copy the following standard styles to the end of the diagram and use them. Match the target ID of `style` with the ID of the `subgraph`.

```mermaid
flowchart LR
  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

## 4. Rules for edges (relationships)

- Use `A --> B` as the basic form, and align the arrows with the direction of the main dependency, use, or sending (person → target system, target system → external system). Include the response in the same line, and use a separate line only for an interaction that is started independently in the opposite direction.
- Give every edge a label that is a short noun phrase or verb phrase. When it is long, break the line with `<br>`.
- Good example: `shop_clerk -->|"Sales registration"| sales_management_system`, `sales_management_system -->|"Accounting journal entry<br>integration"| accounting_system`.
- Bad example: `sales_management_system --> accounting_system` without a label, or using an endpoint such as `POST /api/v1/sales` as a label.

## 5. Naming and notation rules

- Node IDs may be in Japanese, but make them short identifiers without symbols or spaces (e.g. `sales_management_system`, `shop_clerk`).
- Enclose display labels in `"..."` and use them consistently within the diagram, and do not vary the name of the same party or system.
- Place a legend only when readers may mistake the meaning of the symbols, and use the same classes and boundary style as in the main diagram.

## 6. Prohibited content

| Prohibited content                                                               | Reason                                                                  |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Physical table names, physical column names, and full SQL statements             | They exceed the level of detail of a context diagram                    |
| Details such as API endpoints, HTTP methods, and request JSON                    | They are described in the interface specifications                      |
| Implementation class and function names, and lists of specific technology stacks | They are vulnerable to change                                           |
| Details of the internal processes and internal data stores of the target system  | They are represented in the container diagram and the component diagram |
| Relationships whose arrows have no label                                         | Agreement cannot be reached                                             |
