---
specdojo:
  id: specdojo:sysd-index-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: specdojo:sysd-index-recipe
  sample: specdojo:sysd-index-sample
  template: specdojo:sysd-index-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: b21f3975f664c35c4e9922227cf04a68727760c2e280daa85b005dd663744cc8
    date: "2026-12-28"
---

# System Design Index (SYSD Index) Rulebook

This rulebook defines the conventions for the index that gathers the navigation links to the authoritative sources and derived files of a system design, and to what to update at a change.

## 1. General policy

- Have one entry point to the design information per agreed system scope. Do not make it a ledger of all dependent files.
- Keep areas that do not exist as well. For those that do not apply, show the reason and the alternative authoritative source (or the reason why no alternative is needed), and for those that have not been checked, show the open question and its impact.
- Separate authoritative sources from generated files, and do not edit generated files directly.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business acceptance check.

## 2. Position in the documentation

The system design (SYSD) index is the entry point that connects the location of the authoritative sources (SSOT: Single Source of Truth) with the paths of change. The separate design documents are responsible for detailed design decisions, and the operation and test specifications for checks after a change.

## 3. File naming and IDs

- Use `sysd-index.md` for the file name, and place it in the set of system design documents of the target.
- Use an ID of the `sysd-index` family that is unique within the scope, and follow the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] for the namespace and location.
- In the H1, show the system name and that it is an index.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                          | Required | Description                                                                                                                                                                   |
| ---------- | ------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                 | Yes      | Type of the design deliverable                                                                                                                                                |
| `rulebook` | `specdojo:sysd-index-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                              |
| `based_on` | Direct basis                   | Optional | Specify only the direct basis, and do not copy related links. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The template is the authoritative source for the order of headings and the columns of the tables, and this section sets the conditions that the content must satisfy.

| Content area                        | Requirement level      | Condition that must hold                                                                                                                                                                                                                                                                                   |
| ----------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and responsibilities          | Required               | The scope and what is out of scope, and the users and purpose of use are clear. Abbreviations are spelled out at first use                                                                                                                                                                                 |
| Authoritative sources of the design | Required               | Shows the location, responsibility for updates, and verification method for APIs and external integration, data contracts, databases, and migration, module boundaries, settings and execution configuration, jobs and scheduled processing, monitoring, logs, and notification, and source control and CI |
| Derived files                       | Required               | Maps the inputs, the existing generation command, the destination, and where to view the output and when it is regenerated. If nothing is generated, gives the reason                                                                                                                                      |
| Path of change                      | Required               | Leads from the trigger of the change to what to update first, the documents and generated files that follow, and the checks, cases, and expected results                                                                                                                                                   |
| Related specifications              | Required               | The purpose of reference and the state of preparation of the higher-level, same-level, and downstream documents are clear. Distinguishes documents that exist from documents that have not been created                                                                                                    |
| Reservations                        | Conditionally required | When there are design matters that are undecided or not yet in place, shows the open question, the impact, the interim handling, the resolution condition, and what to update after resolution                                                                                                             |

- State the base directory of paths explicitly, and limit a glob to a range that identifies the set.

## 6. Writing guidance

### 6.1. Writing the overview

- Good example: “Used when the developer changes the storage format of the CLI and daily processing. The hardware design of the shop terminal is out of scope.”
- Bad example: “Covers the whole system, and the person in charge checks it as appropriate.” It has no purpose of use and no boundary of the target.

### 6.2. Writing the list of authoritative sources

For an “authoritative source”, write the definition that is updated first. For logs, distinguish the output directory from the settings that determine the format and notification. Connect source control and CI to the authoritative sources of the integration conventions, workflows, hooks, and check scripts.

- Good example: “The database does not apply (files only). The authoritative sources are the schema of the saved record and the migration processing. DEV updates them, and they are verified with a test that reads the existing format.”
- Bad example: “No database.” The reason and the alternative authoritative source are unclear.

### 6.3. Writing the generated files

Compare the script definitions of the target repository with the output destinations, and do not make the same output another authoritative source. Separate business records and execution states from derived files.

- Good example: “Shows the script that generates types from the API definition and the output file; at an API change, they are regenerated and consistency is checked with a build.”
- Bad example: “They are updated by a build.” The input and the output do not correspond.

### 6.4. Writing where to start a change

In addition to normal cases, choose the failure and boundary cases that the change is likely to break. Do not confuse verification to be done from now on with evidence of what has been executed.

- Good example: “At a change to the storage format, update the schema and the migration processing, and use the migration test to confirm that the old format is read successfully and that re-execution causes no duplicates.”
- Bad example: “Check the paths and separation with a representative execution.” It has no target and no expected result.

### 6.5. Writing the links to related documents

Use names that show the role of the documents consistently for the categories. Do not make abbreviations such as C4 / NFR / OPD / DEC alone the required classification; adapt it to the document system of the target. For a document that has not been created, show the alternative reference for the time being.

- Good example: Classify by “Non-functional requirements (NFR)” and “Operations policy and procedures (OPD / OPR)”, and for the operation index that has not been created, show the individual procedures used for the time being.
- Bad example: Call the same non-functional requirements “quality” in one place and “NFR” in another.

### 6.6. Writing the reservations

- Good example: “The notification destination is undecided, so the connection of external notification cannot be verified. For the time being, check the execution logs. After the detection requirements and the notification destination are decided, update the navigation links to the authoritative source of the settings and to the monitoring procedure.”
- Bad example: “To be considered.” The impact and the resolution condition are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                       | Reason                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reproducing values, API messages, SQL, all setting keys, class structures, or detailed operations procedures from the authoritative sources, and making the index a second specification | The index is not a ledger of all dependent files, and authoritative sources are separated from generated files (“General policy”)                                            |
| Treating what does not apply and what has not been checked as the same, and silently omitting areas that have not been investigated                                                      | Areas that do not exist are also kept, with the reason for those that do not apply, and the open question and impact for those that have not been checked (“General policy”) |
| Showing documents that have not been created or have been retired, or commands that do not exist, as current navigation links                                                            | -                                                                                                                                                                            |
| Making the products, file layout, or holding of multiple roles in the actual example of the target system a required structure for all projects                                          | -                                                                                                                                                                            |
