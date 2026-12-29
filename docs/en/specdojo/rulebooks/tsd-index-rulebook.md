---
specdojo:
  id: specdojo:tsd-index-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  recipe: not-needed
  sample: specdojo:tsd-index-sample
  template: specdojo:tsd-index-template
  translated_from:
    locale: ja
    source_hash: 094b8ba974a91faff2134ff15958c1aec0e3b1c60d2d59423aecb524368d0b9b
    date: "2026-12-29"
---

# Technology Stack Index (TSD Index) Rulebook

`tsd-index.md` is the entry-point document that gives an overview of the adopted technologies and their responsibilities, and leads to the authoritative sources for the detailed structure and settings at the time of setup, implementation, operation, and change.

## 1. General policy

- Keep one authoritative source of the index per agreed scope. State the scope explicitly even when there are multiple systems.
- Select the technologies that must be known as premises of the structure and work, not all dependency packages, and leave the detailed settings, procedures, and resource constraints to the detailed TSDs and the authoritative sources of the settings.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle formatting and lint in the validation of the repository, and do not include them in the business acceptance check.

## 2. Position in the documentation

| Document or information                    | Role                                                            | Navigation link from the index                                   |
| ------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------- |
| `tsd-index`                                | List of adopted technologies and their responsibilities         | The entry point that gives an overview of the scope              |
| `tsd-<term>`                               | Details of a technology area or execution platform              | Structure, premises, settings, installation, and operation check |
| TSDs for connection settings and daily use | Client settings and operations                                  | Distinguishes initial setup from usage procedures                |
| Settings files and dependency definitions  | The authoritative source for the versions and settings applied  | Exact versions and effective settings                            |
| `decision` ticket in the register          | Reasons for selection and candidates that have not been adopted | Basis for decisions that the index cannot fully explain          |

- Even if a detailed TSD has not been created, you may write the technologies whose adoption has been confirmed and their responsibilities.
- For multiple uses of the same technology, either put the responsibilities together in one row, or split the rows by scope of application.

## 3. File naming and IDs

- Use `tsd-index.md` for the file name.
- Base the `id` on `tsd-index`, and follow the common metadata conventions for the namespace and uniqueness.
- For the location, follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]], and place it in `030-architecture/020-infrastructure/` of the product documents, next to the detailed `tsd-<term>.md` files. For notes specific to an environment or area, refer to the index without duplicating it.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and the frontmatter schema of deliverables (`deliverable-frontmatter.schema.yaml`) are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field        | Value                                                                        | Required | Description                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`       | `architecture`                                                               | Yes      | Type of the design deliverable                                                                                                                               |
| `rulebook`   | `specdojo:tsd-index-rulebook`                                                | Yes      | Declares the ID of this rulebook                                                                                                                             |
| `part_of`    | Array of IDs of the architecture documents it belongs to                     | Optional | Specify an array of IDs of the architecture documents it belongs to                                                                                          |
| `based_on`   | Array of IDs of the designs and adoption decisions that are the direct basis | Optional | Specify the direct basis as an array of IDs. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |
| `supersedes` | Array of IDs of the old indexes that it replaces                             | Optional | Specify when there is an old index that it replaces                                                                                                          |

## 5. Content requirements

| Content                               | Required    | Purpose and writing requirements                                                                                                                                         |
| ------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview at the beginning             | Yes         | Shows the target system, the environments, and the purpose of use and scope of the index in 1 to 3 sentences                                                             |
| Technology stack index                | Yes         | Maps the category, adopted technology, and responsibility in one main table                                                                                              |
| Notes and navigation links to details | Conditional | When there are detailed TSDs or authoritative sources of settings, shows the conditions common to the whole and the role and conditions of application of each reference |

- Do not fill areas that are out of scope with blanks or provisional technologies.

## 6. Writing guidance

### 6.1. Columns of the technology stack index

| Column                           | Required    | What to write                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Category                         | Yes         | A classification that gives an overview of the purpose of use, such as language, runtime, database, and documentation                                                                                                                                                                              |
| Adopted technology               | Yes         | An identifiable name of the product, service, or technology. When it includes the version, use a consistent level of detail                                                                                                                                                                        |
| Responsibility                   | Yes         | What it takes on, and where in the target system or work                                                                                                                                                                                                                                           |
| Version and authoritative source | Conditional | Place this column when at least one technology has a fixed major version, a compatibility constraint, or a dependency definition that manages its version. The constraint on the version, and the authoritative source for the exact version (a settings file, a lockfile, or a detailed document) |
| Scope of application             | Conditional | Place this column when at least one technology is adopted in some environments or places of execution but not in others, or is optional. The target environment, whether it is required or optional, and the conditions of use                                                                     |
| Details and notes                | Optional    | References to detailed TSDs, and short constraints or reasons for selection                                                                                                                                                                                                                        |

- For the responsibility, show the target and the role in one sentence. Do not write only “for development” or “used”.
- When you group multiple products as an execution platform, lead to the detailed TSD for the breakdown and each role.
- When you include the version in the name of the adopted technology, do not repeat the same information in a separate version column.

### 6.2. Categories and range of coverage

- Runtime technologies: languages, runtimes, and frameworks; data storage and integration; hosting and networks.
- Technologies for development and maintenance: build, tests, static checks, documentation, diagrams, source control, CI/CD, distribution, and operation monitoring.
- Add specific areas, such as an AI execution environment or a local model platform, according to the range of adoption. Do not make the examples a uniformly required structure.

### 6.3. Versions and adoption status

- Use the level of detail that is needed, such as the major version or a compatibility constraint, and if a particular version is indispensable to the adoption decision, show the reason and the authoritative source.
- For patch versions and dependency resolution results, show the reference, such as a lockfile, and do not guess versions that have not been checked.
- Distinguish required from optional, and for an optional technology, show that it has been adopted and its conditions of application. Do not put candidates that have not been adopted or future plans in the index; lead to the `decision` ticket in the register.
- For “the latest version”, show where it is obtained, the update policy, and how to check the version in use.

### 6.4. Detailed documents and updates

- When initial setup, client connection, and daily use are split into separate documents, show the purpose in the name of each reference.
- At the following changes, the Role code responsible for technology selection (example: `ARC`) must revisit the index: adoption or retirement; a change to a responsibility or scope of application; an update of a major version; an addition or deletion of a technology in a dependency definition (such as `package.json`); and a change to a file that specifies the runtime version or to the settings of the execution platform.
- When revisiting the index, check the adopted technology and version of each row against the authoritative source in the “Version and authoritative source” column. It passes when there is no technology that is missing from the authoritative source, no version that differs from the authoritative source, and no prerequisite technology that is in the authoritative source but missing from the index. Also compare the responsibilities and scopes of application with the detailed TSDs, and resolve any mismatch.
- Show details that have not been created and undecided conditions with the common labels, and do not present provisional references or setting values as decided information.

## 7. Prohibited content

| Prohibited content                                                                                     | Reason                                                                                                    |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Leaving a responsibility blank or only rephrasing the name of the technology                           | The role that the adopted technology takes on cannot be judged                                            |
| Listing the adopted structure and undecided candidates without distinguishing them                     | The premises of setup and implementation become wrong                                                     |
| Duplicating the same technology or index without showing the scope of application                      | The responsibility and what to update become unclear                                                      |
| Reproducing all dependency packages or all pinned version values                                       | It goes beyond the purpose of the index and becomes duplicate maintenance with the dependency definitions |
| Expanding detailed settings, connection destinations, build commands, or code in the body of the index | Responsibilities overlap with the detailed TSDs and the authoritative sources of the settings             |
| Making a product used optionally or the structure of an actual example a uniformly required technology | Differences by scope and environment are lost                                                             |
