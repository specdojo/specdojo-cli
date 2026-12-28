---
specdojo:
  id: specdojo:cxd-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  includes:
    - specdojo:cxd-mermaid-rulebook
  recipe: specdojo:cxd-recipe
  sample: specdojo:cxd-sample
  template: specdojo:cxd-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 8418ca0cbe3f675db4adaea44884d77f70167d4bf926687f72098b30ea3d8ea7
    date: "2026-12-28"
---

# C4 Context Diagram (CXD) Rulebook

These rules treat the target system as a single black box, and define its relationships and demarcation of responsibilities with the users and external systems outside the boundary. They cover agreement on the boundary, identification of external dependencies, and the technical constraints and verification viewpoints at the boundary.

## 1. General policy

- Cover one target system (or one agreed system boundary) per file, and do not expand the internal structure.
- Describe the users, the external systems, and the main relationships of use and integration in the diagram and the mapping tables, at a level of detail that leaves no room for different interpretations.
- Follow the [[specdojo:cxd-mermaid-rulebook|C4 Context Diagram Rulebook Using Mermaid]], declared in `includes`, for the drawing notation of the diagram. Make the element names and relationship labels match between the diagram and the tables in the body, and do not write redundant explanations that merely trace the arrows of the diagram in sentences.
- Follow “How to choose the authoritative source and the boundary of references” for where to delegate details, and leave in the CXD only the main points necessary for boundary decisions and the references.
- Record references that have not been created and undecided boundary questions in “Notes / future issues”, separately from the finalized specification.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

### 1.1. Usage situations and what to decide

| Usage situation                             | Problem to prevent                                               | What to decide                                                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Agreement on value and scope                | The responsibilities of the business and the system do not match | The inside and outside of the boundary, what is delegated to whom, the validity of the users and external integrations |
| Start of lower-level design and development | The premises of the lower-level design become vague              | The dependency directions, the trust and execution boundaries, the authoritative sources for details                   |
| Checking quality and operation              | It is unclear what to check when an external dependency fails    | The inputs and outputs at the boundary, the handling of abnormal situations, the targets of testing and monitoring     |

Define the direct users of the system in “Person (people and roles)”.

## 2. Position in the documentation and term definitions

Based on the purpose of use and the scope, the CXD defines the boundary and the external relationships of the whole system at the top level of the architecture design. The input documents in the following diagram are candidates, and the actual basis follows the reference range of each task.

```mermaid
graph TD
    BIZ["Project overview / conceptual data flow<br/>(prj-overview / cdfd)"] --> CXD["C4 context diagram (cxd)<br/>system boundary, users, external systems, relationships"]
    CXD -.->|"Expansion of the internal structure"| C4LOW["Lower-level C4 and infrastructure diagrams<br/>(cnd / cpd / ifd)"]
    CXD -.->|"Reference to authoritative sources of operation and interaction contracts"| IF["UI and CLI specifications / external interface specifications<br/>(uis / clis / ifx-*)"]
    CXD -.->|"Reference to authoritative sources of adopted technologies"| TSD["Technology stack index<br/>(tsd-index / tsd-*)"]
```

The meaning of the elements and the selection criteria are gathered in “Definitions of elements and boundaries”.

## 3. File naming and IDs

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] and the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] for the common principles of naming and location.

- As a rule, make the location `docs/<lang>/product/030-architecture/010-c4/`.
- Make the filename `cxd-<context>.md` (e.g. `cxd-specdojo.md`). Make `<context>` kebab-case of lowercase letters, digits, and hyphens that represents the target system or target context.
- Make the ID `cxd-<context>` for a product document and `<project-id>:cxd-<context>` for a project document. The bundled completed example uses an ID with `specdojo:`, which does not conflict with deliverables.
- Write the document title in the H1 at the beginning of the body, and state explicitly the name of the target system and that it is a C4 context diagram.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                       | Required | Description                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                              | Yes      | Corresponds to `deliverable_type` of this rulebook                                                                                                                                                                                                             |
| `rulebook` | `specdojo:cxd-rulebook`                     | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                               |
| `part_of`  | Higher-level architecture document or index | Optional | Write it when there is a higher-level architecture document or index that this document belongs to                                                                                                                                                             |
| `based_on` | Direct basis of the content                 | Optional | Show only the direct basis of the content that is within the transitive closure of `depends_on` in the deliverable catalog. When a common project context document (such as `prj-overview`) is not in `depends_on`, do not include it; refer to it in the body |

Record dependencies that have not been created and undecided contracts in “Notes / future issues”, and do not add unrelated IDs to fill an empty `based_on`.

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the order of the headings and the skeleton of the tables and entry fields; this section defines the purpose of each content item and whether it is required.

| Section                                                      | Required / optional | Purpose and content requirements                                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                                     | Required            | Shows in one to three sentences and a table the purpose and value of the target system, the scope and what is out of scope of the context diagram, and the main stakeholders and what they check                                   |
| C4 context diagram (Mermaid)                                 | Required            | Shows a context diagram that conforms to `specdojo:cxd-mermaid-rulebook`, and the supplementary notes necessary for reading the diagram (one to three sentences)                                                                   |
| Definitions of elements and boundaries                       | Required            | Defines in tables the target system and system boundary, Person, External Software System, and Relationship, and guides readers to the authoritative sources of the detailed specifications                                        |
| Technical premises, constraints, and verification viewpoints | Required            | Shows the technical premises and constraints at the system boundary (forms of execution, trust boundaries, premises on external dependencies), and the viewpoints for testing and verifying the boundary and external dependencies |
| Notes / future issues                                        | Optional            | Shows the open question, impact, and resolution condition for references that have not been created, undecided boundary questions, and planned staged expansions. Required if any of these apply                                   |

## 6. Writing guidance

This section shows the decision criteria and contrasting examples for each section.

### 6.1. Overview

- Decision criterion: It can be read whose issue the target system solves and what the issue is, how far the scope of this diagram extends, and what is left to lower-level diagrams and other specifications. In addition, the viewpoints that the main stakeholders check and agree on in this diagram are mapped to them.
- Good example: “This diagram treats the sales management CLI as a single system boundary, and defines its relationships with the shop staff and administrator and with the external printing and accounting platforms. See `cnd` for the module structure inside the containers, and `clis` for the command syntax.”
- Bad example: “This diagram is a context diagram that shows the big picture of the system.” The scope and what is delegated to whom are unclear.

### 6.2. C4 context diagram (Mermaid)

- Decision criterion: Following the notation declared in `includes`, there is one target system, and the parties outside the boundary and all relationships can be identified. Leave the node shapes, colors, and syntax to the notation rules. When there is no external system or Person, state the reason explicitly.
- Directly after the diagram, add in one to three sentences the notes necessary for reading it, such as the meaning of the direction of the arrows (the direction of the main use, start, or data sending), the omission of responses, and displays that combine multiple dependencies. Gather the references for details in the relationship table, and do not place explanations that rewrite the arrows of the diagram one by one in sentences.
- Good example: Place only one node, the target system, inside the boundary, and express the inputs, outputs, and calls with Persons and external systems with labels that are short verb phrases or noun phrases (e.g. `Instruct sales registration and aggregation`, `Start AI execution and retrieve results`).
- Bad example: Line up DB tables and internal modules inside the boundary, or write arrows without labels or endpoint URLs in the diagram.

### 6.3. Definitions of elements and boundaries

The decision criterion is that all elements and relationships that appear in the diagram are defined in the tables without omissions or inconsistent wording, and that the demarcation of responsibilities between the inside and outside of the boundary and the authoritative sources of the detailed specifications can be traced. Use the names and labels for comparison with the diagram, and add to the tables the information for decisions that is not in the diagram, such as responsibilities, conditions for use, and the impact of failures.

#### 6.3.1. Target system and system boundary

- State explicitly in a table or items the “system name”, the “core responsibilities provided”, the “range included in the boundary”, and the “range left outside the boundary (out of scope and delegated to)” of the target system.
- Good example: “Inside the boundary: keeping transaction records and receipt copies. Outside the boundary: physical control of the printer (delegated to the printing platform), exchange of cash (done by the shopkeeper on duty).”
- Bad example: “Provides a full set of functions for sales management.” The responsibilities of the system itself and of those it delegates to are unclear.

#### 6.3.2. Person (people and roles)

- The recommended columns are “Person (label in the diagram)”, “Corresponding role”, “Purpose of use and main involvement”, and “Point of contact at the boundary and responsibility for checking”. Map each Person to a business user category that has a direct point of contact in use, operation, or administration.
- Good example: “Shopkeeper on duty: Records cash sales. Checks the status of the checkout and printing, and passes transactions on hold to the person responsible for the shop.” Use business user categories, and do not mechanically list the job titles of the project as direct users.
- Bad example: “User: a person who uses the system.” The purpose of use and the responsibility for checking at the boundary of each role are unclear.

#### 6.3.3. External Software System (external systems)

- The recommended columns are “External system (label in the diagram)”, “Category and position”, “Demarcation of responsibilities with the target system”, and “Impact and handling when absent or failing”.
- List the systems whose integration could be confirmed, and distinguish required dependencies from dependencies used only when a function is selected. Even an external CLI that runs on the same device is outside the boundary if its responsibilities are separate; show unconfirmed connection paths and guarantees on failure as assumptions or open questions.
- Even when you combine multiple external systems in one node, distinguish the conditions for use, the responsibilities, and the impact of failures. For example, even when you combine local history management and remote sharing, do not treat a communication failure as stopping all local operations. When the notes and tables cannot explain the difference, separate the nodes.
- Good example: “Printing platform: Receives the receipt copy from the target system and is responsible for physical printing. The management of checkout records remains in the target system.” Limit guarantees of recovery to confirmed interaction contracts.
- Bad example: “External service: Exchanges data.” The range delegated and the impact of failures are unclear.

#### 6.3.4. Relationship (relationships and interaction contracts)

- The recommended columns are “Relationship ID”, “Starting point → End point”, “Label in the diagram”, “Main points of the information and control exchanged”, “Integration method and boundary”, and “Authoritative source and related specifications”.
- Map the table to all arrows of the diagram, and show the party that starts or refers, the direction, and the authoritative source of the detailed specification (such as `clis`, `ifx-cmd`, `ifx-api`, and `ifx-file`).
- Good example: “`REL-03`: Target system → Printing platform. Exchanges the print request and result; refer to the external command integration specification for details.” The purpose, the direction, and where to update the details are clear.
- Bad example: Copy the full list of argument flags or all fields of a JSON payload into the table. It duplicates the maintenance of the authoritative source for details.

#### 6.3.5. How to choose the authoritative source and the boundary of references

| Target                                        | Authoritative source to which the content is left                               | Information for decisions to leave in the CXD                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Containers and modules inside the system      | C4 container diagram (`cnd`), C4 component diagram (`cpd`)                      | The responsibilities of the target system as a whole and its boundary with the outside                                                       |
| Execution environment and network placement   | Infrastructure diagram (`ifd`)                                                  | The premises on communication across the boundary and forms of execution (such as local execution and external communication)                |
| Adopted technologies, runtimes, versions      | Technology stack index (`tsd-index`), individual technology definitions (`tsd`) | Only the technical premises that affect the architecture boundary                                                                            |
| Screen operations and CLI operations of users | UI specification (`uis`), CLI specification (`clis`)                            | Who operates the target system for which purpose                                                                                             |
| Interaction contracts with external systems   | External interface specifications (`ifx-index` / `ifx-*`)                       | The purpose and direction of the integration, an overview of the information passed, and the handling at the boundary when absent or failing |

- For authoritative sources that have not been created, record the necessary boundaries and contracts and the impact in “Notes / future issues”.
- Decision criterion: The boundary can be explained by the CXD alone, and the details of values, syntax, and structures have their own place to be updated. A good example is “leave the purpose of the integration, and delegate the messages to the interface specification”; a bad example is “place only a link to the authoritative source, and omit the demarcation of responsibilities”.

### 6.4. Technical premises, constraints, and verification viewpoints

- Decision criterion: The technical premises and constraints necessary for the system boundary to hold (such as the execution environment, network reachability, the management boundary of authentication and secrets, and approval gates by humans) are stated explicitly, and the testing and acceptance viewpoints for the boundary and external dependencies can be identified.
- Divide it into two subsections (or tables), “Technical premises and constraints” and “Verification viewpoints for the system boundary and external dependencies”, and map the verification viewpoints to relationship IDs or target boundaries. Distinguish matters to confirm that are passed to the verification design from guarantees already confirmed in a contract or implementation.
- Good example: “Check whether the checkout result and the print result can be distinguished when the external command times out. Confirm in the interaction contract who manages the authentication and what information is passed to the outside.” It distinguishes the verification target from the confirmed guarantees.
- Bad example: “Consider security, and test sufficiently.” The concrete constraints and verification targets are unclear.

### 6.5. Notes / future issues

- Decision criterion: Distinguish the finalized specification from lower-level documents that have not been created and undecided external integrations, and show the open question, the range of impact, and the resolution condition. Place the declaration of an assumption in the definition of the boundary concerned, and show here the condition for revisiting it and the affected boundaries and relationships.
- Good example: “The conditions for reprinting when the print result is unknown are undecided, and there is a risk of double printing. Resolved by defining the conditions for comparison and reprinting, and confirming that the paper can be compared without executing the checkout again.”
- Bad example: “Details will be considered separately.” It cannot be judged which boundary is affected and what has to be confirmed to resolve it.

## 7. Prohibited content

| Prohibited content                                                                                               | Reason                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Mixing internal containers, internal modules, or physical DB tables into the diagram                             | It exceeds the level of detail of a C4 context diagram, and overlaps with the responsibilities of `cnd`, `cpd`, and `dts` |
| Copying the details of command arguments, API endpoints, or JSON payloads into the body                          | To prevent duplicate maintenance with authoritative sources such as `clis`, `ifx-*`, and the references (PJR-2GD6)        |
| Relationship arrows without labels, or mismatches of element names and labels between the diagram and the tables | Stakeholders can no longer agree on the system boundary and the content of the integration                                |

## 8. Maintenance rules

- Revise the CXD when the system boundary, the target roles, the kinds of external systems or the direction of integration, or the constraints or verification viewpoints at the boundary change. For changes that only add an option to an external command or split an internal module, reflect them in the respective authoritative sources (such as `clis`, `ifx-*`, and `cnd`), and check that the boundary definitions of the CXD are not affected.
- Check consistency, specifically for the CXD, with `cnd`, `cpd`, and `ifd`, which expand the boundary; `uis` and `clis`, which define the points of contact of users; `ifx-*` for external integration; and the boundary tests and acceptance criteria.
- After editing the diagram, check all Mermaid blocks in the “C4 context diagram (Mermaid)” section with `npx specdojo-docs-lint mermaid <document-path>`, and leave no syntax errors or unchecked diagrams. Also confirm in the rendered preview that the element names and relationship labels are readable.
- In the acceptance check, trace the Persons, the relationships, and what is delegated to whom from the purpose of use, and compare the cases in which an external dependency is absent, fails, or has an unknown result. The document passes if the diagram and tables correspond, the demarcation of responsibilities, the place to update the details, and what is checked and the expected results can be identified, and unconfirmed guarantees are not asserted.
