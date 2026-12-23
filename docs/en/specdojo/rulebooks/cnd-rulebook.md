---
specdojo:
  id: specdojo:cnd-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  includes:
    - specdojo:cnd-mermaid-rulebook
  recipe: specdojo:cnd-recipe
  sample: specdojo:cnd-sample
  template: specdojo:cnd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 8a0e8128cba3ca2ff734a3d7c762e6f898a276b6f4af24936bb9492b6c992f9c
    date: "2026-12-23"
---

# C4 Container Diagram (CND) Rulebook

These are the rules for dividing the target system into its main units of execution and deployment and its data stores, and for defining their responsibilities, connections, and premises of placement. They cover the boundaries passed to infrastructure design and integration tests, and leave the internal implementation and integration syntax to their respective authoritative sources.

## 1. General policy

- Cover one target system, and inherit the users, external dependencies, and demarcation of responsibilities of the higher-level C4 context diagram. State explicitly any extension of the scope and any assumptions.
- Divide containers as units of execution and deployment, and do not divide them only because of function names or source directories. A data store may be a set of files or a repository; do not assume the introduction of a DB product.
- The diagram explains the main paths, and the body explains the responsibilities, conditions of use, and technical constraints. Do not place explanations that trace the arrows of the diagram in sentences.
- Follow the [[specdojo:cnd-mermaid-rulebook|C4 Container Diagram (CND) Rulebook Using Mermaid]] in `includes` for the notation. Do not redefine shapes, colors, or syntax in this document.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation and term definitions

A container does not mean the use of Docker, and the system boundary is distinguished from the physical placement on the same device or the same network.

The higher-level context diagram covers the boundary between the target system and the outside, this diagram its internal structure, the component diagram the inside of each container, and the infrastructure diagram the physical placement and network. The technology stack, references, schemas, and external interface specifications are the authoritative sources for versions, command syntax, and data structures.

## 3. File naming and IDs

- Follow the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] and the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common rules.
- Make the filename `cnd-<context>.md`, and identify the target with lowercase letters, digits, and hyphens. As a rule, place product documents in `docs/<lang>/product/030-architecture/010-c4/`.
- Make the ID `cnd-<context>` for a product document and `<project-id>:cnd-<context>` for a project document. Show in the H1 the target name and that it is a C4 container diagram.
- Give each relationship an ID of the form `REL-01`, unique within the document, and map the endpoint names and labels in the diagram to the definition table. Do not renumber relationship IDs only because of a name change.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                    | Required | Description                                                                                                                                                       |
| ---------- | ---------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                           | Yes      | -                                                                                                                                                                 |
| `rulebook` | `specdojo:cnd-rulebook`                  | Yes      | Specify the main rulebook. Do not make the notation part the main rulebook                                                                                        |
| `based_on` | Higher-level context diagram and similar | Optional | Limit it to the direct basis of the content that is within the transitive closure of `depends_on` in the catalog. Refer to the common project context in the body |

Explain assumptions in the body, and do not substitute an added metadata field for the explanation.

## 5. Content requirements

The template is the authoritative source for the order of the headings, the columns of the tables, and the skeleton of the entry fields; this section defines what each section must mean.

| Role of the section                         | Required    | Content that must be satisfied                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                    | Required    | Shows the target, the correspondence to the higher-level diagram, the purpose of use, and what is out of scope                                                                                                                                                                                                                                                                              |
| Structure diagram                           | Required    | Places the main containers and stores within one system boundary, and connects the direct users and external dependencies. Adds a label to every relationship                                                                                                                                                                                                                               |
| Definitions of elements and boundaries      | Required    | Explains the inside and outside of the boundary, the points of contact of users, the responsibilities, technology category, and premises of placement of the containers, the authoritative sources and generated files among the stores, the conditions of use and impact of failure of the external dependencies, and the method and authoritative source for details of the relationships |
| Technical premises and verification targets | Required    | Distinguishes run time from build time, local from remote, and the read/write boundaries. Identifies the targets of the integration checks by relationship ID or element name                                                                                                                                                                                                               |
| Handoff of undetermined matters             | Conditional | When there are assumptions or undetermined paths or placements, leaves the open question, the affected elements and relationships, the interim handling, and the resolution condition                                                                                                                                                                                                       |

When no Person, external system, or store applies, write that fact and the reason in the definition field. As a guideline, have about 2 to 7 main containers, but do not add execution units without a basis to reach that number.

## 6. Writing guidance

Refer to the higher-level standards for common metadata and terms; this section covers only the decisions specific to the CND.

### 6.1. Overview

- Show which target of the higher-level diagram is broken down, in which usage situation the diagram is used, and what it helps decide about placement and integration.
- When you add something that the higher-level diagram does not cover, such as a viewing path, explain whether it changes the core responsibilities or is a derived delivery path.
- A Person in the diagram represents a point of contact in the use of the system, and is distinguished from the list of people who check the design.
- Good example: “Divides the sales system into a screen, a processing service, and a record store, and shows the path from input in the shop to saving”. Bad example: “The big picture of a convenient system”. In the latter, the target and the purpose of the division cannot be judged.

### 6.2. C4 container diagram (Mermaid)

- Choose candidates by responsibility and by unit of execution and deployment. For lines that hold only at build time and for optional external dependencies, show the condition in the label or a note.
- Good example: “Site → Document store: refer to documents to publish (at build time)”. Bad example: “Site → Document store: integration”. In the latter, it cannot be judged whether the store must be accessed while the site is running.
- Note whether an arrow is the direction of the request or the direction in which information moves, and make the meaning clear even when you omit the response.
- “Main paths” are the paths that realize each purpose of use and external dependency in the higher-level diagram. Identify the container in charge of each path, and for paths that are not drawn, show the reason they are out of scope. Do not omit elements or relationships only because of the guideline for their number.

### 6.3. Definitions of elements and boundaries

- Explain the boundary, Person, Container, Data Store, External Software System, and Relationship separately. Make the names and relationship labels match the diagram.
- Show the responsibilities, form of execution and deployment, and known technology category of each container. Treat unconfirmed technology names and hosts as assumptions, and do not list internal modules.
- The recommended columns of the relationship table are “Relationship ID”, “Starting point → End point”, “Label in the diagram”, “Method, conditions, and main points of the information”, and “Authoritative source for details”. Leave syntax and lists of fields to the references.
- Good example: “The document repository holds the authoritative source of the specifications, and the viewing site distributes the files generated from it”. Bad example: “Save all data in the GitHub DB”. The latter confuses files, the version control mechanism, and the sharing service.
- Show whether an external dependency is always required or needed only when a function is selected. When multiple parties update a store directly, do not take the omission of a line as a guarantee that there is only one writer.
- Map a definition to every node of the diagram, and a unique relationship ID and definition row to every relationship. The pass criterion is that the starting points, end points, labels, and inside and outside of the boundary match between the diagram and the tables; also resolve elements and relationships that remain only in the tables.

### 6.4. Technical premises, constraints, and verification viewpoints

- Separate the input needed for the design of the placement from the input that is not decided. Do not fill in the number of hosts, ports, or product versions and treat them as agreed.
- Using relationship IDs, show the integration targets, such as saving, generation, and external calls, and the results to observe. Do not go as far as defining the details of test cases or recovery procedures.
- For each path passed to the downstream integration verification, write the result in the normal case, and for external dependencies and save destinations, write the statuses to distinguish when they are absent, fail, or have an unknown result. Do not present undetermined expected results as verified guarantees; make them open questions to carry over.
- Good example: “Check separately that the source cannot be read at build time, and that the published site can be referred to”. Bad example: “Carry out integration tests”. In the latter, the target and the impact of a failure cannot be identified.

### 6.5. Notes / future issues

- Separate `_ASSUMPTION_` from decided matters, and record the open question, the affected elements and relationships, the interim handling, and the resolution condition.
- Show where a change to a boundary, container, or connection has an impact: the higher-level diagram, the lower-level component diagram, the infrastructure diagram, the interaction contracts, or the integration verification.
- Good example: “The hosting destination and the range of publication are undetermined. Because the deployment of the site and the viewing path cannot be determined, confirm whether the candidate satisfies the range of publication, and reflect the result in the placement and connection conditions. Until then, cover only the local build”. Bad example: “Think about hosting later”. In the latter, the impact and the resolution condition are unclear.

### 6.6. Verification and pre-approval check

Check the content passed to the design of the placement and the integration verification in the following order.

| Check                   | Procedure                                                                                                                                                                                         | Pass criterion                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and paths         | Trace the containers in charge and the paths from the purposes of use and external dependencies in the higher-level diagram                                                                       | Each path corresponds to the diagram, and there is a reason for being out of scope for the paths that are not drawn                                                                         |
| Elements and boundaries | Read the text, arrows, and boundaries of the diagram, and compare them with the definition tables in both directions                                                                              | The conditions for correspondence in “Definitions of elements and boundaries” are met, and the inside and outside of the boundary and the directions of the relationships can be read       |
| Integration targets     | For each relationship ID, compare the results observed in the normal case and when absent, failing, or with an unknown result with “Technical premises, constraints, and verification viewpoints” | Every path passed downstream has a result for the normal case, and for save destinations and external dependencies the statuses in abnormal cases and the records kept can be distinguished |

Do not treat unconfirmed expected results as verified, and leave the open question and impact in “Notes / future issues”. Correct mismatches, and for paths that cannot be checked, write the reason and the limits on follow-up work and mark them as not judged yet.

## 7. Prohibited content

| Prohibited content                                                                                                                                                        | Reason                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Drawing a feature list, classes, code functions, or the source hierarchy as containers as they are                                                                        | Because containers are divided as units of execution and deployment, and not only because of function names or source directories |
| Confusing the set of files of a store, the history operations of Git, and a remote sharing service as one execution unit                                                  | -                                                                                                                                 |
| Copying the arguments and payloads of interfaces, the lists of fields in schemas, SQL, or the list of versions in the technology stack                                    | Because the internal implementation, integration syntax, and versions are left to their respective authoritative sources          |
| Showing a relationship that holds only at build time as a permanent connection, or writing a placement, retry, or guarantee of saving without a basis as a decided matter | -                                                                                                                                 |
