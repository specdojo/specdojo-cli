---
specdojo:
  id: specdojo:cpd-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  includes:
    - specdojo:cpd-mermaid-rulebook
  recipe: specdojo:cpd-recipe
  sample: specdojo:cpd-sample
  template: specdojo:cpd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 835d73fbb46557ccff4a13b828986ea7308018981de18b4d90916225eb09bbba
    date: "2026-12-23"
---

# C4 Component Diagram (CPD) Rulebook

These rules are for dividing the inside of one container into its main responsibilities, and defining the dependency directions and the information handed over at the boundaries. They cover the implementation placement and the design input for integration tests, and leave class structures and integration syntax to the respective detailed specifications.

## 1. General policy

- Choose one target container from the higher-level C4 container diagram, and inherit the boundaries of users, external dependencies, and stores. Do not take another container in as an internal component.
- The unit of division is a part that has its own responsibility and its own inputs and outputs. Use about 5 to 15 main components as a guideline, and do not divide to reach a number or mechanically by command or file.
- The diagram is responsible for the main dependencies, and the definition tables are responsible for the responsibilities, the handover of information, and the constraints. Show the reason for choosing the main paths and the range omitted, and do not make it a list of all functions and all calls.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.
- The [[specdojo:cpd-mermaid-rulebook|CPD Mermaid Notation Rulebook]], applied by `includes`, is the authoritative source for the notation; do not redefine shapes, colors, or syntax in this document.

## 2. Position in the documentation and term definitions

A container is a unit of execution and deployment defined by the higher-level diagram, and a component is a set of logical responsibilities inside it. The dependency direction is the direction from the starting point to the end point of the main use or request; distinguish it from the time order and from the direction of the response data.

The higher-level diagram covers the boundaries between execution units, and this diagram covers the internal responsibilities of one unit. The infrastructure design, implementation, references, schemas, and external interface specifications are the authoritative sources for the physical placement, internal classes, values, syntax, and data structures.

## 3. File naming and IDs

- Follow the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] and the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common rules.
- Make the filename `cpd-<context>.md`, using a name of lowercase letters, digits, and hyphens that identifies the target container. As a rule, place product documents in `docs/<lang>/product/030-architecture/010-c4/`.
- Make the ID `cpd-<context>` for a product document and `<project-id>:cpd-<context>` for a project document, and show the target name and the type of diagram in the H1.
- Give each relationship an ID of the form `REL-01`, unique within the document, and map the end points and labels of the diagram to the relationship table. Do not renumber IDs only because of a name change.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Place the metadata under `specdojo:`.

| Field      | Value                   | Required | Description                                                                                                                                                                        |
| ---------- | ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`          | Yes      | -                                                                                                                                                                                  |
| `rulebook` | `specdojo:cpd-rulebook` | Yes      | Make this the main rulebook. Do not make the notation part the main rulebook                                                                                                       |
| `based_on` | Higher-level CND        | Optional | Connects the higher-level CND that is the basis for the target container. Refer to the external interfaces and term definitions to apply from the corresponding places in the body |

A learning example that uses a higher-level diagram that is not bundled must state explicitly in the overview that the reference is fictional and why `based_on` is not connected. In an actual project, this exception cannot be used to treat an unconnected dependency as resolved.

## 5. Content requirements

The template is the authoritative source for the order of the headings, the columns of the tables, and the skeleton of the entry fields; this section defines the requirements on meaning.

| Role of the section                         | Required    | What it must contain                                                                                                                                                                                                                                                                                            |
| ------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                    | Required    | The target container in the higher-level diagram, the correspondence with the business purpose, the purpose of the division, the design decisions that use it, what is out of scope, and the certainty                                                                                                          |
| Structure diagram                           | Required    | One container boundary, the main components, the users, stores, and external dependencies that are points of contact, and labeled relationships                                                                                                                                                                 |
| Definitions of elements and boundaries      | Required    | The demarcation between inside and outside, the responsibilities, inputs and outputs, and logical placement of the components and the rationale for adopting them, the conditions for using external dependencies, and the information exchanged in the relationships and the authoritative sources for details |
| Technical premises and verification targets | Required    | The constraints of the dependencies, the results to distinguish on failure, and the observation points of integration verification linked to relationship IDs                                                                                                                                                   |
| Handoff of undecided matters                | Conditional | When there are assumptions or unconfirmed places: the target and open question, the affected elements and relationships and subsequent design, and the interim handling and resolution condition                                                                                                                |

When there is no applicable Person, store, or external system, write the reason why it does not apply in the definition field. Limit the logical placement to where each responsibility is placed inside the container, and do not assert source paths that could not be confirmed.

## 6. Writing guidance

Refer to the higher-level standards for the common metadata and naming; the following covers the decisions specific to dividing into components.

### 6.1. Overview

- Write which container in the higher-level diagram you expand, for which design input you use it, and what you do not cover.
- For the business issues of the intended audience, the impact of leaving them unaddressed, and the expected value and success criteria, always place references to the corresponding places in the higher-level needs and purpose. If they are not defined in the higher-level documents, leave them as an open question, and do not determine the business success in the CPD alone.
- Distinguish a proposed design from the confirmed structure of the implementation, and mark an unconfirmed division as _ASSUMPTION_: with its impact and where to confirm it.
- Good example: “Divide the inside of the sales processing service, and pass the responsibility boundary between saving and printing to integration design. Leave the details of resending to the integration specification”. Bad example: “Show the details of the whole system”. The criterion is whether the target and the use can be limited.

### 6.2. C4 component diagram (Mermaid)

- Place stores and other containers outside the boundary when the higher-level diagram places them outside the target container. Do not use the fact that they run on the same device as a reason to place them inside the boundary.
- State explicitly whether the arrows represent dependencies or requests, and explain whether the response is included in the same relationship. Also show briefly the range of the main paths that is omitted.
- Good example: “Checkout processing → Print integration: print request for the saved shop copy”. Bad example: “Checkout processing ↔ Common processing: processing”. The criterion is whether the responsibility and the dependency direction can be read.

### 6.3. Definitions of elements and boundaries

- For each component, describe its own responsibility, the kinds of input and output, and its logical placement in the container. When you show the placement in the implementation, add the basis; if it is unconfirmed, leave it as an open question.
- Map the rationale for adopting the main divisions, sharing, and dependencies to the business purpose referred to in the overview or to technical constraints. Explain together the responsibilities divided for the same reason, and do not repeat the higher-level purpose in each row.
- The recommended columns of the relationship table are “Relationship ID / Starting point → End point / Information exchanged and conditions / Authoritative source for details”. Distinguish other external containers, stores, and external systems, and write authoritative sources that have not been created provisionally in backticks.
- Good example: “Checkout processing receives the checked line items and returns the finalized result. Print integration handles whether printing succeeded”. Bad example: “Checkout processing does everything for sales”. The criterion is whether the responsibility for updates can be separated from other components.

### 6.4. Technical premises, constraints, and verification viewpoints

- Show the dependencies on common mechanisms, the external requests, and the distinction between authoritative sources and derived content, to the extent necessary for the target container. Do not write unconfirmed guarantees of mutual exclusion, atomicity, or retry.
- Map the input conditions and the results to observe to relationship IDs or element names. Do not list all test cases or record the results of running them.
- Good example: “When printing fails after a successful save, observe the sales result and the unprinted state separately”. Bad example: “Test the normal and abnormal cases sufficiently”. The criterion is whether what is checked at each boundary can be identified.

### 6.5. Notes / future issues

- Distinguish assumptions and unconfirmed matters from determined facts with the common labels, and map them to the target elements and relationship IDs.
- Make the items to record “Target and open question / Impact and subsequent deliverables / Interim handling and resolution condition”, and show the impact on boundaries, contracts, integration design, and work order.
- Good example: “When the print response of `REL-08` is missing, the result is unknown. Automatic resending is not allowed, and the acceptance of the path is put on hold, until the recovery conditions and the integration observation points of the external interface are determined”. Bad example: “Consider in the future”. The criterion is whether the unconfirmed conditions and what subsequent design has to decide can be identified.

### 6.6. Judging verification and agreement

In the acceptance check, compare in the following order.

1. Map all elements of the diagram to the definition tables or the explanation of the boundary, and all relationships to unique relationship IDs. Elements and relationships that are only in the definition tables need a reason for the omission.
2. Compare the placement inside and outside and the dependency directions with the higher-level diagram, and check that no unexplained difference remains. Also check that, in the rendered diagram, no element names or relationship labels are cut off, and that the inside and outside of the boundary and the end points of the arrows are legible.
3. For the normal case and for the case of failure or a missing response on the main paths, trace the input conditions, observed results, and detailed contracts from the relationship IDs. If all correspond and the results can be distinguished, the document passes; if there is a contradiction or gap, it fails; if a contract or observation method is not yet in place, it is not judged yet, and the acceptance of the path is put on hold.

Good example: “Trace a missing print response after saving, and the saved sale and the unknown print result can be checked separately”. Bad example: “It can be accepted because the arrows are connected”. The criterion is whether the result at each boundary and the unconfirmed range can be explained.

### 6.7. Checking the impact of changes and maintenance

The triggers for updating are a change of the boundary in the higher-level CND, the addition, combination, or retirement of a responsibility, a change of the contract of an external interface or store, a mismatch with the implementation, and a premise refuted by integration verification.

- From the elements and relationship IDs to change, trace the impact on the higher-level CND, term definitions, external interfaces, and lower-level data and detailed design. Keep the diagram and the definition tables in correspondence.
- Check whether consequential updates are needed for the implementation, schemas, referring documents, generated files, and operations procedures, and for the integration observation points and test specifications. Update values, syntax, and structures in their respective authoritative sources, and do not duplicate them in the CPD.
- Good example: “Combining the save responsibilities changes the end point of `REL-05`, and affects the diagram and relationship table, the data design, the correspondence with the implementation, the observation points for save failures, and the start condition of the integration work”. Bad example: “Replace only the diagram”. The criterion is whether you can explain, for each affected item, whether an update is needed and the basis.

## 7. Prohibited content

| Prohibited content                                                                                                                                                | Reason                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Drawing multiple units of execution and deployment as one container, or asserting without a basis that a component is a separate service                          | -                                                                                          |
| Managing lists of classes, functions, and files, command options, API syntax, data items, or value constraints in duplicate with the detailed specifications      | Class structures and integration syntax are left to the respective detailed specifications |
| Writing relationships without labels, arrows with mixed meanings of direction, or names and connections that do not correspond between the diagram and the tables | -                                                                                          |
| Writing unconfirmed dependencies, physical placement, or guarantees of failure recovery as determined facts                                                       | -                                                                                          |
