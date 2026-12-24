---
specdojo:
  id: specdojo:dmd-index-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  recipe: not-needed
  sample: specdojo:dmd-index-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: b7fa70879af5a7e15ec60ae183b7c9b2b008dcba529fb2b2a718425fd5e26e4a
    date: "2026-12-24"
---

# Data Migration Design Index Rulebook

The entry point of the data migration design (`dmd-index`) is a document that fixes the common policy of the migration, the `run_id` conventions, and the common verification policy, and leads to the `dmd-<term>` of each target. This document defines the criteria for creating it.

## 1. General policy

- Make the common policy the authoritative source, and delegate the details of each target to `dmd-<term>`.
- Define the conditions under which re-execution gives the same result, and pass or fail of the verification.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle formatting and lint in the validation of the repository.
- _UNDECIDED_: Whether `recipe` and `template` are needed has not been decided (the template is handled in PJR-WYTX). Until it is decided, “Content requirements” is authoritative for the structure at the time of creation; resolve this before making the document ready.

## 2. Position in the documentation

It receives the targets, success conditions, and allowable downtime of `mip-index`. `dmd-<term>` covers the individual designs, `mtp-*` covers the design of the rehearsal and evidence, and `cop-*` covers the procedure on the day.

For a small migration, it can be enough to create only `dmd-<term>` without creating this document. For the conditions, follow “Migrations that do not create downstream deliverables” in the [[specdojo:mip-index-rulebook|Migration Plan Rulebook]].

## 3. File naming and IDs

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for naming and location.

- Make the filename `dmd-index.md`, and in a project, place it in the migration domain `060-migration-planning/`.
- The ID is `dmd-index` in the product specifications, and `<project-id>:dmd-index` in a project (e.g. `prj-0001:dmd-index`). The ID of the sample follows the common standard.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Place the document name in the H1.

| Field      | Value                         | Required | Description                                             |
| ---------- | ----------------------------- | -------- | ------------------------------------------------------- |
| `type`     | `data`                        | Yes      | Represents the entry point of the data migration design |
| `rulebook` | `specdojo:dmd-index-rulebook` | Yes      | Declares the ID of this rulebook                        |

## 5. Content requirements

In the body, place the following sections in this order; all of them are required.

| Heading                                                                  | Acceptance criteria                                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (index)                                                         | Shows the purpose (reproducibility and ensuring quality) and the scope in 1 to 3 lines                                                                              |
| Common policy (extraction / conversion / exclusion / idempotency / logs) | The choice between full / incremental and the increment basis, the principles and basis of conversion / exclusion, idempotency, and the required log items          |
| `run_id` conventions (naming / numbering / recording / how to refer)     | How to name and number, and how to associate the logs / loaded data / comparison reports                                                                            |
| Common verification policy (types / criteria / evidence / storage)       | The comparison procedures for counts / samples / key values, the difference of 0 or tolerance ε and its reason, and the storage location and naming of the evidence |
| List of targets (scope / out of scope / owner / corresponding documents) | A list of the targets / what is out of scope / owners / corresponding DMDs, and consistency with `mip-index`                                                        |
| Related documents (required)                                             | Navigation links to each `dmd-<term>`. If there are no separate volumes, state explicitly “(this document only)”                                                    |

## 6. Writing guidance

Refer to the sample declared in `sample` of the frontmatter for a completed example.

### 6.1. `run_id` conventions (naming / numbering / recording / how to refer)

- **Decision criterion**: The execution date, target, and round can be identified from the name, and the logs, loaded data, and comparison reports can be traced with the same `run_id`.
- **Good example**: Give `DMD-YYYYMMDD-<term>-NN` (a sequence number within the day) to the name of the comparison report and to the loaded data.
- **Bad example**: “Give an identifier to each execution” (the naming, the numbering, and what it is given to are unclear).

### 6.2. Common verification policy (types / criteria / evidence / storage)

- **Decision criterion**: For each type of verification, there are a pass criterion (a difference of 0, or a tolerance ε and its reason) and a unit in which the evidence is stored, and pass or fail can be judged.
- **Good example**: “Compare the old / new sales by period; difference of 0. Store the report by `run_id`”.
- **Bad example**: “Confirm that there are no problems after the migration”.

### 6.3. List of targets (scope / out of scope / owner / corresponding documents)

- **Decision criterion**: The targets and what is out of scope match the list of migration targets in `mip-index`, and each target has a policy, an owner, and a corresponding DMD.
- Make the recommended columns “Category / Target (logical name) / Old → new / Policy (full / incremental) / Owner / Corresponding DMD”.
- In “Owner”, write the role that carries out the migration work with a Role code in the member definitions of the adopting project (e.g. `DEV`). Use `-` for what is out of scope.
- **Good example**: “Data / Orders / old.orders → new.orders / Full / DEV / dmd-order-data”.
- **Bad example**: Write your own abbreviation (e.g. `Mig`) or the name of an individual in “Owner” (it cannot be compared with the member definitions).

## 7. Prohibited content

| Prohibited content                                                                                                                                              | Reason                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Writing individual conversion specifications or execution procedures in duplicate with `dmd-<term>`                                                             | The common policy is the authoritative source here, and the details of each target are delegated to `dmd-<term>` |
| Leaving out the navigation links for the targets / what is out of scope and the corresponding DMDs, the `run_id` conventions, or the common verification policy | -                                                                                                                |
