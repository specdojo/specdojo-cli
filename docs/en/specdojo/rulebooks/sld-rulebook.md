---
specdojo:
  id: specdojo:sld-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:sld-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: a36c02e16d8d5ca4e7fedf8d7cd1c538978f18043fe8c65ff5edd52f718a38eb
    date: "2026-12-22"
---

# Storage Location List (SLD) Rulebook

This rulebook sets the criteria for defining, for the storage locations of the physical items, paper forms, electronic data, and runtime files handled in the business, what is placed there, whether it is shared, its lifetime, and whether it may be deleted (whether and on what conditions it may be deleted or disposed of).

## 1. General policy

- **Purpose and scope of application**: This rulebook applies to `sld-*.md`. Cover every storage location for which it is necessary to decide “what is placed where, whether it is shared, how long it is kept, and whether it may be deleted”, such as shelves and safes in shops and warehouses, storage locations of paper ledgers, directories in the repository, state areas local to a device, worktrees for work, and temporary directories.
- **References to authoritative sources and responsibility boundaries**: The conceptual data store definition (CDSD) is the authoritative source for conceptual management units, authoritative-source categories, and update responsibilities; the business data dictionary (BDD) and schemas are the authoritative sources for the structure of data items; the references and the implementation are the authoritative sources for the directory structure and the details of the CLI. Organize them in SLD by location from the viewpoints of what is stored, sharing range, lifetime, and whether deletion is allowed; do not restate the details of the authoritative sources.
- **Level of detail**: Make one row of the list a category of storage locations for which the decisions on sharing range, lifetime, and deletion are the same. Do not list every individual file name; group them at a level of detail that prevents mistaken deletion and neglect.
- **Composition of the kata**: Because this rulebook determines the six standard columns and the five-section structure, and a skeleton in a separate file would mean double management, make `recipe` and `template` `not-needed`.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business verification of the deliverable.

## 2. Position in the documentation

SLD takes the management units of CDSD and the business flow of the business process specifications, and defines in which physical or logical location they are placed and how they are shared, retained, and disposed of. The type name in the [[specdojo:deliverables-reference|Deliverables Reference]] is “Storage Location Definition (`sld`)”; the titles and body text of individual documents call it “Storage Location List”.

```mermaid
graph TD
  BPS["Business processes and data flow (BPS / CDFD)"] -->|"Inputs, outputs, and triggers"| SLD["Storage Location List (SLD)"]
  CDSD["Conceptual data store definition (CDSD)"] -->|"Management units, authoritative-source categories, update responsibilities"| SLD
  BDD["Business data dictionary (BDD)"] -->|"Identification and meaning of records and physical items"| SLD
  SLD -->|"Decision criteria for deletion, moving aside, and cleanup"| OPR["Business and maintenance operations (OPR)"]
  SLD -.->|"Consistency check of locations and sharing control"| IMPL["Location definitions in the implementation, directory reference"]
```

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location of documents in the repository.

## 3. File naming and IDs

- **File name**: Use `sld-<term>.md`, and make `<term>` lowercase kebab-case that represents the target system or business domain (e.g. `sld-specdojo.md`, `sld-inventory.md`).
- **Document ID**: Use `sld-<term>` for deliverables of product specifications and `<project-id>:sld-<term>` for project-specific deliverables, and make it match the declaration in the deliverable catalog. Do not assign the old `sll-` prefix to new IDs (only for IDs of documents not yet created that other documents already mention, state the migration relationship explicitly and map them).
- **Document title (H1)**: Use `# Storage Location List (<target domain or target system>)`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                 | Required | Description                                                                                                                                                                                                               |
| ---------- | --------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `data`                                                                | Yes      | Type of the storage location list deliverable                                                                                                                                                                             |
| `rulebook` | `specdojo:sld-rulebook`                                               | Yes      | Declares the ID of this rulebook                                                                                                                                                                                          |
| `based_on` | IDs of documents already created (such as the corresponding `cdsd-*`) | Yes      | Write the IDs of the documents actually read and used as the direct basis. When the deliverable catalog has `depends_on`, limit them to those within its transitive closure, and do not include documents not yet created |

```yaml
---
specdojo:
  id: sld-specdojo
  type: data
  status: draft
  rulebook: specdojo:sld-rulebook
  based_on:
    - cdsd-planning
    - cdsd-execution
    - cdsd-sharing
---
```

## 5. Content requirements

Use the following five-section structure as the standard for the body.

| Section                                                                          | Required    | Content and acceptance criteria                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview                                                                         | Required    | The target domain, who uses it for which decision, and the scope. Put the division with adjacent specifications together in “Mapping to related specifications and implementation locations, and verification”, and do not restate it here |
| Storage location list                                                            | Required    | All storage locations are defined with the six standard columns, and what is placed there, whether it is shared, its lifetime, whether it may be deleted, and the conditions before deletion can be determined                             |
| Decision criteria for deletion, moving aside, and recovery                       | Required    | Shows the handling of each deletion category, the response for each situation of mistaken deletion, leftover state, and loss, and the recovery path and contact                                                                            |
| Mapping to related specifications and implementation locations, and verification | Required    | Puts the division with adjacent specifications and the mapping of storage locations together in one table, and makes it possible to follow the steps and pass criteria of the business acceptance check                                    |
| Matters to confirm and impact of changes                                         | Conditional | Place it when there are unresolved matters, missing premises, or additions or changes of storage locations, and show the open questions and their impact (interim handling)                                                                |

“Matters to confirm and impact of changes” is conditional so that domains with neither unresolved matters nor planned changes do not have to create an empty section.

### 5.1. Standard columns of the storage location list

Place the following six columns in this order in the table of “Storage location list”. When it contains both physical and logical locations (or locations in the repository and locations local to a device), divide it into tables with the same six columns, or arrange the rows in an order that makes the categories clear.

| Column name                                                     | Content and decision conditions                                                                                                                                                                                                          |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage location                                                | The logical name of the location, and its physical place or directory path or environment variable pattern (e.g. `docs/ja/projects/<id>/execution/`, `${XDG_STATE_HOME}/...`)                                                            |
| What is placed there                                            | The physical items, forms, and files stored, and their role (such as authoritative source, history, derived view, lock, or temporary data). Show them in representative units                                                            |
| Related processes and operations                                | The business processes or commands that place things in the location, refer to them, or collect them (separate multiple entries with commas)                                                                                             |
| Whether it is shared                                            | A category such as `Shared via Git (tracked)`, `Not shared (.gitignore, regenerated in each environment)`, `Not shared (local to a device)`, or `Shared in the shop (kept locked)`, and the sharing range                                |
| Lifetime and management frequency                               | The period from placement until it disappears or moves (such as permanent, while the task is running, daily, or monthly), and the triggers for checking, cleanup, and rotation                                                           |
| Whether and on what conditions it may be deleted or disposed of | A category of `Not deletable` / `Conditionally deletable` / `Deletable` (for physical items, `Not disposable` / `Conditionally disposable` / `Immediately disposable`), and the conditions before deletion and the means of regeneration |

Write only the points needed for the decision in the cells, and move the steps to the table by situation in “Decision criteria for deletion, moving aside, and recovery”.

### 5.2. Requirements for deciding on deletion, moving aside, and recovery

- The table of “Storage location list” is authoritative for the conditions before deletion of each location; in other sections, refer to the table and do not rephrase them.
- As the handling of each category, show the steps to take instead of deletion when a `Not deletable` location is no longer needed (such as marking it `deprecated`, moving it to an archive area or another storage location, or the approval procedure after the retention period ends).
- Show the handling when the conditions cannot be met for a `Conditionally deletable` location (such as keeping it and carrying it over, or contacting the person responsible).
- As the response for each situation, put the steps for checking and responding, the person in charge, and the contact in a table for each situation, such as mistaken deletion, locks and work areas left by an abnormal end, loss and damage, and lack of capacity. For `Deletable` locations, show the regeneration command after deletion or the trigger for recreating them.

### 5.3. Requirements for mapping to related specifications and implementation locations, and verification

- Make it possible to trace to which storage location each management unit of the CDSD depended on and each status of the STSD corresponds (and, when there is a management unit not registered on the CDSD side, how it is handled).
- When covering storage locations of software or repositories, show the mapping to the implementation modules and configuration files that handle path resolution and exclusion from sharing (e.g. `.gitignore`, path resolution functions, the directory layout reference). Do not copy function bodies or the full text of schemas.
- For the acceptance check, define the steps and pass criteria for each of the following viewpoints.
  1. **Match with location and technical constraints**: The path categories, Git tracking and exclusion, and the separation method of device-local areas and worktrees match the implementation and references. The behavior of the implementation when something is missing or damaged does not contradict whether deletion is allowed.
  2. **Coverage of records and statuses**: No storage location is missing for the records and management units defined in the CDSD and other documents in `depends_on`, and there is no contradiction with the business requirements for retention and sharing.
  3. **Effectiveness of deletion and recovery decisions**: For every storage location, it is possible to identify whether it may be deleted, what to check before deletion, and the impact after deletion or the steps for regeneration.
- In the verification, write only the steps that confirm the conclusions about storage locations; leave tests of the behavior of adjacent specifications (such as CLI exit codes) to those specifications and do not write them.

### 5.4. Requirements for unresolved matters and impact of changes

- Do not decide by guessing items whose storage location or retention period is undecided; mark them with `_UNDECIDED_` or `_TODO_` and write the open questions and their impact in “Matters to confirm and impact of changes”. Do not create columns for the category, person in charge, or decision timing of a management ledger; track them in the register.
- For a new storage location, a path change, or a change of the sharing category, write as the impact the effects on the CDSD, the directory reference, `.gitignore`, build and regeneration processing, and backup and cleanup steps.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the whole picture of a completed example. In writing each section, follow the decision criteria and the good and bad examples below.

### 6.1. Overview

- **Decision criterion**: The beginning makes clear who uses the list for which operational or design decision, and what its scope is.
- **Good example**: “Defines the storage boundaries between authoritative documents, execution history, and derived views in the repository, and state files, worktrees, and temporary directories local to a device, so that locations that may be deleted and locations that must be kept can be distinguished at cleanup and failure recovery.”
- **Bad example**: “Shows the list of SpecDojo directories.” (It is unclear who uses it for which decision)

### 6.2. Storage location list

- **Decision criterion**: All six standard columns are concrete; “Whether it is shared” states the means of sharing (such as Git tracking, `.gitignore`, or device-specific), and “Whether and on what conditions it may be deleted or disposed of” states the category and the conditions.
- **Good example**: “Display pages of YAML (`docs/**/generated/*.md`) and `.specdojo/doc-index.json` / Derived Markdown views and the document index / `specdojo build` (`yaml-pages`, `index`) / Not shared (excluded by `.gitignore` and generated in each environment) / Regenerated at build / `Deletable`. Can be regenerated with `specdojo build`. However, even under the same name `generated/`, exclude the execution locks and resume state of grade (`execution/grade/generated/`) and the old routine state of the migration source (`routines/generated/`), because they cannot be regenerated”
- **Bad example**: “`generated` folder / Generated files / Build / None / As needed / May be deleted” (The path range, the mechanism that excludes it from sharing, and the means of recovery after deletion are ambiguous)

### 6.3. Decision criteria for deletion, moving aside, and recovery

- **Decision criterion**: For each situation, “what to check, how to respond, and whom to contact” is written at the level of actions, and the conditions before deletion refer to the table of the list.
- **Good example**: “`exec run` ended abnormally and left a lock in `execution/exec/.locks/` / Confirm that `exec run` is not running in the same repository, and then delete it. Deleting it while running breaks the execution records through double execution / DEV”
- **Bad example**: “Delete lock files with care depending on the situation.” (Neither the conditions to check nor the impact of mistaken deletion is clear)

### 6.4. Mapping to related specifications and implementation locations, and verification

- **Decision criterion**: The management units of the CDSD and the implementation files (path resolution and sharing settings) that form the basis are identified, and the mapping to storage locations and the verification steps can be understood in one place.
- **How to write the tables**: Before each table, write in one sentence what is mapped to what, or what is checked and what must be satisfied for acceptance. Make the column names and viewpoints words that readers can understand without guessing the content (e.g. “Every record and status has a location” instead of “Coverage”).
- **Good example**: “The execution history area (`execution/runs/`, `execution/conventions/`) corresponds to the execution records in the [[cdsd-execution|Conceptual Data Store Definition (Project Execution)]] and to the path resolution in `src/shared/run-records.ts`, and is retained as an authoritative source tracked by Git.”
- **Bad example**: “Confirm that it is consistent with the whole implementation source code.” (It cannot be traced to which specification or which implementation module it corresponds)

### 6.5. Matters to confirm and impact of changes

- **Decision criterion**: Matters unresolved in upstream specifications (such as the CDSD) are carried over without hiding them, and it is clear which rows of the document and which parts of the implementation are affected when they are decided.
- **Good example**: “`_UNDECIDED_`: Storage path and retention period of monitoring results and records of cost work (an unresolved matter in the [[cdsd-execution|Conceptual Data Store Definition (Project Execution)]]). When decided, add a row to “Storage location list”.”
- **Bad example**: Writing an undecided storage location as a decided path by guessing, or writing “Nothing in particular” although there are unresolved matters.

## 7. Prohibited content

| Prohibited content                                                                                                                     | Reason                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A row definition that lacks any of “what is placed there”, “whether it is shared”, “lifetime”, or “whether it may be deleted”          | It causes operators to make wrong decisions that lead to mistaken deletion or neglect                                                                             |
| Descriptions of whether deletion is allowed without conditions, such as “delete as appropriate” or “manage depending on the situation” | The matters to check before deletion and the means of regeneration cannot be determined, which leads to the loss of authoritative data and unintegrated worktrees |
| Rephrasing the conditions before deletion in sections other than “Storage location list”                                               | The same conditions are written in multiple places and drift apart at revision                                                                                    |
| Copying the full attribute lists of conceptual data stores, JSON Schemas, or source code implementations                               | It means double management with the CDSD, BDD, schemas, and implementation, and causes inconsistencies when the authoritative sources are updated                 |
| Writing an undecided storage location or retention period as decided by guessing without a basis                                       | It makes operational constraints that have not been agreed on into established facts and conflicts with subsequent design and implementation                      |
| Including the execution of document formatting and lint in the business acceptance check                                               | Repository validation and business verification get mixed, and the steps that confirm the decisions on storage and deletion get buried                            |
