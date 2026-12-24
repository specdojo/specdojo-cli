---
specdojo:
  id: specdojo:sf-index-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:sf-index-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: a3e5bca25b786d9c176082a5a19a384034b7643890af4edadeb800d51a4adb05
    date: "2026-12-23"
---

# System Functions Index Rulebook

`sf-index.md` is the entry-point document that shows the overall structure of the functions and how they correspond to business process specifications (BPS), points of contact with users, and individual function specifications. Use it for scope decisions, function decomposition, and checking that the test targets are covered.

## 1. General policy

- Keep one authoritative index per system or agreed scope. When it covers multiple systems, state the scope explicitly at the beginning.
- Identify functions starting from the business process areas, and map every area to functions or to a reason for not systematizing it.
- In the rows of the index, use the six standard columns of “System functions index” and keep them to summaries and references. Leave inputs, outputs, behavior, and acceptance criteria to the individual function specifications.
- Distinguish the processing that the system performs (recording, validation, generation, and launching) from the decisions left to humans. Do not count decisions on approval or finalization as system functions.
- Even when the upstream BPS or the specifications of the points of contact have not been created, you may create the index from a basis that has been checked, such as the deliverable catalog. Do not treat mappings that have not been compared as decided; track them as unresolved matters.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status` and approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business acceptance check.

## 2. Position in the documentation

| Document or information                                  | Relationship to the index and division of roles                                                                                                                                                                                                          |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sf-index`                                               | Overall structure and coverage of the functions, and the place where function IDs are assigned. The subject of this rulebook                                                                                                                             |
| `sf-<term>`                                              | Inputs, outputs, processing requirements, constraints, and acceptance viewpoints of an individual function referred to from a row of the index. Does not cover overall coverage                                                                          |
| Business process specification (BPS)                     | Authoritative source for business triggers, processing steps, and decisions. The starting point for covering and allocating functions                                                                                                                    |
| Specifications of the points of contact (CLIS, UIS, IFX) | Authoritative sources for how to use command groups, screens, and external interfaces, their inputs and outputs, and their syntax and screen layout                                                                                                      |
| Deliverable catalog                                      | Authoritative source for whether an individual specification is needed, its dependencies, and its done criteria. Register an individual specification before adding it; for a function without one, the summary in the row of the index is authoritative |

- The [[specdojo:sf-rulebook|System Function Specification Rulebook]] is the rulebook for individual function specifications. This document covers only the index hub.
- Create the index from the higher-level purpose and scope, the business process areas and the BPS, the specifications of the points of contact, and the deliverable catalog. Decide the allocation from business to functions first, and use the implementation, schemas, and references to check the references and the current constraints.

## 3. File naming and IDs

- Use `sf-index.md` for the file name and `sf-index` for the deliverable ID. `sf-index` is reserved for the index hub; do not use it for an individual function.
- Use `SF-<AREA>-<NN>` for function IDs. `<AREA>` is an abbreviation in uppercase letters that represents the function area (e.g. `POS`, `EXEC`), and `<NN>` is a two-digit sequence number within the area.
- Once a function ID is assigned, do not change its meaning. When a function is retired or merged, do not reuse the ID, and leave the reason for removing it from the index in the unresolved matters or in the change record.
- Give priority to the declaration in the deliverable catalog for the location, and follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common principles of naming and management boundaries.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                        | Required | Description                           |
| ---------- | ---------------------------- | -------- | ------------------------------------- |
| `type`     | `requirement`                | Yes      | Represents the system functions index |
| `rulebook` | `specdojo:sf-index-rulebook` | Yes      | Declares the ID of this rulebook      |

Put the document name in the H1.

## 5. Content requirements

Start with the following sections.

| No. | Section title          | Required    | Purpose and requirements                                                                                                                                                                                       |
| --- | ---------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| -   | Opening overview       | Yes         | Shows the target system, the purpose of use of the index, and the scope in one to three sentences                                                                                                              |
| 1   | Purpose and scope      | Yes         | Shows how what can be decided with the index relates to the higher-level purpose, the business problem of the intended audience, the scope and what is out of scope, and who uses the index for which decision |
| 2   | Function structure     | Yes         | Shows the responsibilities with the five recommended columns of “Function structure”, and shows the business process areas that are not systematized and the reasons                                           |
| 3   | System functions index | Yes         | Maps the six standard columns of “System functions index” in one main table                                                                                                                                    |
| 4   | Unresolved matters     | Conditional | When there are mappings that have not been compared or references that have not been created, shows the open questions, the affected function IDs and references, and the interim handling                     |

- Make it possible to check every business process area in both the function structure and the index. If it is possible to trace from the index to the function structure, and from the function structure to the business process areas, do not create a separate table for checking coverage.
- When there are so many rows that the areas are hard to tell apart in one table, you may divide the section into subsections by function area. Use the same columns in all subsections.

## 6. Writing guidance

For common matters, refer to the higher-level purpose and scope, the BPS, and the specifications of the points of contact as the authoritative sources, and keep the allocation and the responsibility boundaries in the index.

### 6.1. Purpose and scope

- Write the business problem to solve and what can be decided with the index, and refer to the higher-level purpose. Do not end with an introduction to the system or an enumeration of functions.
- State the scope and what is out of scope as a pair. In what is out of scope, include as needed the decisions made by humans, the internal processing of external products, and the details of individual functions.
- Show who uses the index for function decomposition, the implementation scope, identifying test targets, and checking the correspondence with the business.
- Good example: “To reduce missed entries at a shift change, the shop representative and the developer check the division of responsibilities between sales and inventory. Recording and reconciliation in the shop are in scope, and the final decision on ordering is out of scope.”
- Bad example: “List the functions of this system.” It is unclear what is decided with the index and what its scope is.

### 6.2. Function structure

- Divide the function areas on the basis of the groups of business process areas. When you put processing with a different business division and responsibility into the same area, or split one division, show the reason.
- In “System responsibility”, write what the system does with verbs, such as record, validate, generate, and launch. In “Decisions left to humans”, write the decisions that are not systematized, such as approval, finalization, and policy decisions.
- When there are business process areas that are not systematized, show those areas and the reasons (such as that manual work is enough, that an external service handles them, or that it was agreed that they are out of scope). When there are none, state that explicitly too.
- The recommended columns are “Function area”, “Abbreviation”, “Business process area”, “System responsibility”, and “Decisions left to humans”.
- Good example: “Execution cycle: covers everything from accepting a task for execution to verification, integration, and recording the result. The business approval of completion is left to humans.”
- Bad example: “Execution cycle: manages tasks.” There is no boundary between what the system does and the human decisions.

### 6.3. System functions index

| Column                         | Required | Content                                                                                                                                                                                                 |
| ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Function ID                    | Yes      | ID in the form `SF-<AREA>-<NN>`                                                                                                                                                                         |
| Function name                  | Yes      | A noun phrase that makes the business responsibility clear. Do not use an implementation module name or a command name as the function name                                                             |
| Summary                        | Yes      | Shows in one sentence what is taken as input and what is finalized, recorded, or generated                                                                                                              |
| Business process specification | Yes      | ID of or link to the corresponding BPS. When there are several, list them, including the one that represents them                                                                                       |
| Point of contact               | Yes      | The point of contact that starts the function, such as a screen, a CLI command group, an external interface, or automatic execution, and a reference to its specification. If there is none, the reason |
| Individual specification       | Yes      | Link to the individual function specification, or its handling, such as “Summarized in this row”                                                                                                        |

- You may rename the point of contact column to match the kind of contact (“Screen” if it is mostly screens, “CLI” if it is mostly a CLI). The specification of the point of contact is the authoritative source for syntax, arguments, and screen layout; do not copy them into the index.
- When one point of contact (a command group or a screen) spans several functions, use a separate row for each function, and note the overlap after the table.
- When the boundary of a function does not match the divisions of the business processes (such as when a function also handles the records of another area), note the division of responsibilities after the table.
- Good example: “`SF-EXEC-02` Deliverable assessment: a runner independent of the editor evaluates deliverables, and records the grade and findings.”
- Bad example: “`SF-EXEC-02` grade: grade command.” The function name is a command name, and it is unclear what is finalized.

### 6.4. Unresolved matters

- For each open question, show the affected function IDs and references, the impact on subsequent design, implementation, and verification, and the interim handling.
- When you have placed a provisional mapping because the upstream BPS or the specification of a point of contact has not been created, show that mapping and its basis. Also make it an open question when the basis for coverage (such as the dependencies in the deliverable catalog) does not match the scope of the index.
- Take the creation or revision of an upstream specification, the addition, retirement, or merging of a function, and a change to a point of contact or individual specification as triggers for comparing again. From the function ID, identify what is affected in the BPS and the index, the function decomposition and component design, the points of contact, implementation, schemas, generation processing, and operations procedures, and the test targets, and leave a reason for each that does not apply.
- Good example: “The responsibility of `SF-INV-01` for updating inventory is provisional because the BPS has not been created. Who updates the inventory has not been agreed on, and a design that depends on this boundary cannot be finalized.”
- Bad example: “Check the mapping later.” Neither the open question nor the affected functions and design are clear.

### 6.5. Judging completion and continued maintenance

Carry out the acceptance check of the index with the following steps and pass criteria. Leave the results and the unmet conditions in the review record, and after a change, recheck the affected rows of the index and the references.

| Viewpoint                       | Check procedure                                                                                                           | Pass criterion                                                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business coverage and purpose   | Compare the higher-level purpose and the business areas with the function structure and the BPS in each row               | The scope serves the purpose, every area has a function or a reason for being out of scope, and the summaries do not contradict the responsibilities in the BPS                                                         |
| Function boundaries             | Compare all function IDs, the area abbreviations, and the notes on responsibilities after the table                       | The IDs are unique and correspond to the areas, and the overlaps of responsibilities and the division with external parties and humans can be used as design input                                                      |
| Points of contact and detailing | Compare the points of contact and the individual specifications with the specifications they are based on and the catalog | It is possible to trace the point of contact that starts each function and the authoritative source of its specification, and to distinguish the functions that are detailed from the functions summarized in the index |
| Test targets                    | Map all function IDs to test targets, and check the six required columns and the provisional mappings                     | No function is missing, and the content of the required columns and the open questions and impact of the parts that have not been compared can be identified                                                            |

- Good example: “Compare with the BPS the handovers from both the sales function and the receiving function to the inventory check; inventory is not updated twice, and all three functions can be mapped to test targets.”
- Bad example: “All cells of the table are filled in, so it is complete.” The business coverage and the responsibility boundaries have not been checked.

## 7. Prohibited content

| Prohibited content                                                                                                                                 | Reason                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Creating the index by enumerating implementation modules or commands without checking the business process areas                                   | It is impossible to judge omissions from the business specifications and functions that do not correspond to the business |
| Copying command syntax, arguments, screen layouts, or schema fields into the index                                                                 | It means duplicate maintenance with the specifications of the points of contact and the schemas                           |
| Linking to an individual specification that is not registered in the deliverable catalog as if it existed                                          | It causes dead links and leaves the decision to create the document unmade                                                |
| Treating mappings that have not been compared, or references that have not been created, as decided without leaving them in the unresolved matters | They are not compared when the upstream specifications are created, and errors remain                                     |
| Reusing a function ID or changing its meaning                                                                                                      | References from individual specifications, tests, and change records break                                                |
