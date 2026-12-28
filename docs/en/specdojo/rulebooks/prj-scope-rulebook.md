---
specdojo:
  id: specdojo:prj-scope-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-scope-recipe
  sample:
    - specdojo:prj-scope-sample
    - specdojo:kinuya-accounting-prj-scope-sample
  template: specdojo:prj-scope-template
  translated_from:
    locale: ja
    source_hash: ccbe1075b8cdb3b351a27730d81ca93ae503261249cd3a22b6393e3f211a43f2
    date: "2026-12-28"
---

# Project Scope Rulebook

This rulebook defines the criteria for writing a project scope with which stakeholders can agree on what is done this time, what is not done, and how to decide when a boundary changes.

## 1. General policy

- The target is the **project scope** (the scope, what is out of scope, decisions on boundaries, and the change policy).
- This document calls what is not handled this time “out of scope”. The column name “Target (Out)” in the out-of-scope table has the same meaning.
- The purpose is to make the scope and what is out of scope checkable, and to align the premises of the subsequent success criteria, assumptions and constraints, organization of issues, and planning.
- The scope is not design detail; it is a boundary definition for checking the business value, the impact on users, the matters to agree on, and the responsibility boundary.
- Delegate the detailed success assessment and acceptance criteria to `prj-success-criteria-and-acceptance-criteria`, the premises, constraints, and dependencies to `prj-assumptions-constraints-dependencies`, and the issues and approaches to `prj-issues-and-approach`.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

The project scope is a document that defines the scope and what is out of scope on the basis of the background, necessity, and expected benefits shown in the project overview. Subsequent documents go into detail on the premise of the boundaries in this document.

```mermaid
flowchart LR
  POV["prj-overview<br/>Project overview"]
  PSC["prj-scope<br/>Project scope"]
  SAC["prj-success-criteria-and-acceptance-criteria<br/>Success criteria and acceptance criteria"]
  ACD["prj-assumptions-constraints-dependencies<br/>Assumptions, constraints, and dependencies"]
  PIA["prj-issues-and-approach<br/>Issues and approach"]

  POV --> PSC
  PSC --> SAC
  PSC --> ACD
  PSC --> PIA

  classDef target stroke-width:4px
  class PSC target
```

## 3. File naming and IDs

### 3.1. Recommended location

- Place it in `docs/ja/projects/<project-id>/020-project-definition/prj-scope.md`.
- Follow [[specdojo:docs-structure-guide]] for the section structure under the project.
- When you put reference diagrams or supplementary materials in separate files, connect them with reference links from the text of the scope.

### 3.2. Recommended document ID

- Recommended: `<project-id>:prj-scope`
  - Example: `prj-0001:prj-scope`

### 3.3. Recommended filename

- Recommended: `prj-scope.md`

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                               | Required | Description                                                                                                                                                                                                   |
| ---------- | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                           | Yes      | Represents a management document of the project                                                                                                                                                               |
| `rulebook` | `specdojo:prj-scope-rulebook`       | Yes      | Declares the ID of this rulebook                                                                                                                                                                              |
| `based_on` | Documents that are the direct basis | Optional | If `prj-overview` exists, include it to make the background, necessity, and expected benefits correspond to the scope. If the deliverable catalog has `depends_on`, limit it to within its transitive closure |

Use `# Project Scope: <project name>` for the H1.

## 5. Content requirements

Each section must satisfy the following content, and the declared template is the authoritative source for the heading order and entry fields. The opening sentence directly under the H1 is optional; when you include it, write in one sentence which boundaries this document defines on the basis of the project overview.

### 5.1. Project scope

| Number | Section                          | Required | Content and acceptance criteria                                                                       |
| ------ | -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| 1      | Target business operations       | Yes      | Target business operations, areas of activity, usage situations, and impact on users                  |
| 2      | Target system                    | Yes      | Target systems, deliverables, documentation system, infrastructure, and range of external integration |
| 3      | Target period                    | Yes      | Initial target period, decision event, and separation from continuous improvement                     |
| 4      | Out of scope                     | Yes      | What is explicitly not done, the reason, and the condition for handling it later                      |
| 5      | Criteria for deciding boundaries | Optional | Decision principles for when you are unsure, order of priority, and SSOT                              |
| 6      | Scope change policy              | Optional | Where to start a change, impact assessment, approver, and recording method                            |

## 6. Writing guidance

### 6.1. Common

- Describe at a level of detail from which the scope, what is out of scope, the impact on users, and the matters to agree on can be read. Follow `Prohibited content` for not writing design details.

### 6.2. Target business operations

- Writing in units of the actual work, decisions, and areas of activity instead of function names, and adding the intended audience, usage situation, and impact on users, is recommended.
- When the purpose is a documentation system, the development of rules, or preparation for publication, you may describe them as “target areas of activity”.
- Include both what is created and what is brought to a state in which it can be operated and managed.
- Good example: “Manage in-shop inventory, including receiving, stocktaking, and disposal”. Bad example: “Build an inventory screen” (it is only a function name, and the usage situation and impact cannot be read).

### 6.3. Target system

- Each row must support one of the target business operations, and which target business operation it supports must be readable from the content or boundary. Do not include rows that support no target business operation.
- Include executable tools and CLIs, authoritative management data, and deliverables generated from an authoritative source in the target system if the project develops, changes, or operates them. When the owner, editing method, or responsibility differs, separate them into different rows.
- When you include generated files, describe in the boundary the authoritative source they are generated from, and whether they may be edited directly.
- When you include external integration, a publication platform, or supporting tools, describe the setup, connection, and use that the project takes on separately from the responsibility of the external service or external tool itself.

Recommended table:

| Target | Content | Boundary |
| ------ | ------- | -------- |

### 6.4. Target period

- When the date is not decided, you may write it on the basis of an event.
- State explicitly up to which period this scope includes, such as the initial release, first publication, start of operation, or continuous improvement.
- When you use milestones or a schedule as the basis for the period, only refer to them from the text, and do not include them in `based_on` (to prevent a reverse dependency on subsequent documents).
- If it is undecided, state explicitly that it is undecided, and add the condition or decision point for deciding it.

### 6.5. Out of scope

- State explicitly what is not included this time.
- Recommended: Add the reason why it is out of scope (such as cost, effect, responsibility boundary, suitability for publication, or a later phase).
- For an out-of-scope item with a large impact on users, also show the condition for handling it later or when it will be reconsidered.
- Good example: write “Management of multiple shops” together with the reason that adoption in the operation of a single shop has priority, and the condition that it is reconsidered after that adoption. Bad example: “Other functions” without a reason.

Recommended table:

| Target (Out) | Reason | Notes |
| ------------ | ------ | ----- |

### 6.6. Criteria for deciding boundaries

- Write the SSOT (decision principles) that can be referred to when you are unsure.
- When the order of decisions is important, use a list with priorities.
- Choose a basis for decisions that suits the nature of the project, such as business value, impact on users, suitability for publication, ease of maintenance, or usability by AI.

### 6.7. Scope change policy

Write the following in each row of the recommended table.

| Item                    | What to write                                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Where to start a change | Who proposes a change, and where                                                                                                                                                                             |
| Impact assessment       | The viewpoints of assessment (business value, impact on users, effort, cost, due dates, operation, and risk), and the deliverables affected (such as the deliverable catalog, schedule, and management plan) |
| Approver                | The role that makes the final decision on a scope change                                                                                                                                                     |
| Where to record         | Where the reason for the decision and the range of impact are recorded. If there are adopted changes, their IDs and one-line summaries                                                                       |

Keep changes made along the way after the agreement (such as additions to the scope) as follows.

- Assign an ID to each change, and write the reason for adopting or rejecting it, the content before and after the change, and the documents corrected, where changes are recorded. When a project register is used, record it as a change request (`change-request`) item; when it is not used, decide on one place.
- Correct each section of this document to the content after the change, and do not write the history of the change.
- When a change is adopted in a document that omitted this section, adding this section and showing where changes are recorded is recommended.
- Good example (where to record): “Record of changes. The addition of the monthly check document is CH-01”. Bad example: writing the history in the target business operations, such as “It was initially out of scope, but was added at the request of the tax accountant”.

## 7. Prohibited content

| Prohibited content                                                                        | Reason                                                                                         |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Design details (such as DB design and API design)                                         | They are delegated to the product specifications and design documents                          |
| Not describing what is out of scope                                                       | The boundary becomes vague, which causes rework                                                |
| Rows of the target system that support no target business operation                       | The shared understanding of estimates, priorities, and the responsibility boundary breaks down |
| Personal information such as personal names and contact details, or nonpublic information | Use in a public repository is assumed                                                          |
| Going into detail on the acceptance criteria or the GO / Not GO decision                  | To prevent overlapping responsibilities with the success criteria and acceptance criteria      |
