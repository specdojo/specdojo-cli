---
specdojo:
  id: specdojo:cdsd-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  recipe: not-needed
  sample: specdojo:cdsd-sample
  template: specdojo:cdsd-template
  translated_from:
    locale: ja
    source_hash: 2e3cc2318e8c9d3ca388fe517206f105afd634c1cf328d3010a99e49c24bb9f1
    date: "2026-12-29"
---

# Conceptual Data Store Definition Rulebook

These rules define the criteria for defining the management units, uses, and responsibility for updates of the sets of information that a business continuously keeps and refers to.

## 1. General policy

- **Scope of application**: These rules apply to `cdsd-*.md`, used in the handover from business analysis and requirements definition to design. In addition to books and ledgers, include definitions, execution records, derived views, and report records that people finalize, if they are managed in the business.
- **Input**: Check the scope, dependencies, and acceptance criteria in the deliverable catalog, the higher-level purpose, and the related BDD and process specifications. Map whether each main management unit is adopted, and its use, to that basis.
- **Level of description**: Make each row of the list an independent management unit. Do not split a unit only because there are multiple files; distinguish units when the authoritative-source category, level of detail, or responsibility for updates differs.
- **Out of scope**: For the types and allowed values of all fields, storage formats, command syntax, status transitions, and the details of recovery operations, refer to the respective schemas, type definitions, references, status definitions, and operations procedures. Leave only the explanations needed to decide the conceptual management boundaries.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation and term definitions

- **Conceptual data store**: Information that is kept and referred to as one set in the business. It does not necessarily correspond one to one to a physical storage location or a DB table.
- **Division of responsibilities with adjacent specifications**: The BDD covers the business meaning of fields, the CCD covers the associations between concepts, the process specifications and CDFD cover the flow in which information is created and used, and the storage location list covers the physical and logical locations. The CDSD connects these through management units and responsibility for updates.

## 3. File naming and IDs

- Make the filename `cdsd-<term>.md`, and make `<term>` a kebab-case name that represents the target business domain. Combine the content in units on whose management boundaries the readers can agree, such as a process group.
- Make the document ID `cdsd-<term>` for a deliverable of the product specifications and `<project-id>:cdsd-<term>` (example: `prj-0001:cdsd-execution`) for a project-specific deliverable, and make it match the declaration in the deliverable catalog. Identify each data store in the document uniquely by name, and do not mix different management units that have the same name.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location, and resolve it from the `base_path` of the catalog and the `path` of the deliverable. The basic location is under the data model of the business specifications; do not change the path in an existing catalog by guessing.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required; place the metadata under `specdojo:`. Place the display name in an H1 that makes the target domain clear.

| Field      | Value                                         | Required | Description                                                                                                                                                                                                                                                    |
| ---------- | --------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `data`                                        | Yes      | Represents a conceptual data store definition                                                                                                                                                                                                                  |
| `rulebook` | `specdojo:cdsd-rulebook`                      | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                               |
| `based_on` | IDs of the documents used as the direct basis | Optional | Record the created documents that were actually read and used as the direct basis. When there is a catalog, limit them to those within the transitive closure of `depends_on`, and do not add merely related documents or documents that have not been created |

## 5. Content requirements

The following five-section structure is the standard for the body.

| Section                                                        | Required    | Content and acceptance criteria                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                                       | Required    | Shows the intended audience, the usage situations, the business issues and the impact of leaving them unaddressed, the expected decision results, and the scope and what is out of scope with the basis for them. Refer to the higher-level documents for content already explained there |
| Conceptual data store list                                     | Required    | All management units in the scope are defined with the six standard columns, and can be compared with the scope in the catalog                                                                                                                                                            |
| Authoritative-source categories and responsibility for updates | Required    | For every row of the list, it can be identified whether it is an authoritative source or derived or reference information, the generation source, the update trigger, the constraints on use, and the Role codes in charge                                                                |
| Related specifications and verification                        | Required    | From each management unit, the authoritative sources of the dictionary, process, and constraints that are its basis, the verification targets, and the checking procedure can be traced                                                                                                   |
| Matters to confirm and impact of changes                       | Conditional | When there is an undecided matter, a gap, or a contradiction, or a revision or retirement, shows the open question and the impact (interim handling). If there is none, write “None” or omit the section                                                                                  |

### 5.1. Standard columns of the list

Fix the order of the columns to the following order. References to related specifications and supplementary notes may be placed in a separate table or in the body, but map them by data store name.

| Column name             | Content and decision conditions                                                                                                                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data store name         | The business name that corresponds to the BDD and the glossary. As a rule, use a singular noun in Japanese, and when you use a customary or official name, show where it is defined (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) |
| Corresponding processes | The business processes that create, update, or use it. When there are several, separate them with commas                                                                                                                                                                                                     |
| Main content            | Show in noun phrases the representative information that makes clear what is managed. Do not list all fields                                                                                                                                                                                                 |
| Update timing           | Show the event or cycle in which it occurs and the conditions under which it applies                                                                                                                                                                                                                         |
| Level of detail         | The smallest unit of recording and the context that identifies it. Do not confuse multiple units, such as history and summaries                                                                                                                                                                              |
| Main uses               | Show whose business decision or check it is used for. It must correspond to the purpose in the overview                                                                                                                                                                                                      |

Make the trigger concrete in the update timing, such as “Event (at checkout finalization)”, “Daily (when the shop closes)”, “Monthly (closing)”, “Yearly (settlement of accounts)”, and “As needed (when a definition changes)”. Multiple triggers may be written together, and industry-specific events are not limited to these examples.

### 5.2. Authoritative-source categories and responsibility for updates

- For an authoritative source, show what the information determines. For derived and reference information, show the document ID or management unit of the generation source, the trigger for regeneration, and the reference time. For report records that people finalize, state the range of that decision explicitly.
- Show the persons in charge of updating and of checking with Role codes, and distinguish processes that only refer to the data store from processes that update it. For business constraints such as direct editing, regeneration, and appending, add the reason or a reference to the authoritative source.
- If the unit of storage or handover is needed to decide a boundary, add references to the target files and operations procedures. Do not copy detailed path rules or the internal structure of the implementation. Also map the contact for update failures and inconsistencies, and the references to the correction and recovery procedures.

### 5.3. Tracing to related specifications

- Identify by document ID the related BDD, CCD, glossary, process specifications, CDFD, and applicable storage location list (SLD). Map which of the name, content, level of detail, inputs and outputs, and place of management is compared. It is not necessary to create, for form's sake, a kind of related document that does not exist.
- When a schema, type, implementation, or reference is the authoritative source, make the referenced documents, such as the BDD, traceable, and check the sources of input and destinations of output, including external systems, and the constraints on updates. Do not duplicate the details of structures as definitions of the CDSD itself.
- When a related document is not yet in place, leave in “Matters to confirm and impact of changes” the basis that is missing and the range that can be decided at present. Do not use a dependency that is not yet in place as an implicit reason for excluding a target row.

### 5.4. Verification and acceptance criteria

Compare the scope and the list by hand, check the authoritative-source categories, generation sources, and dependencies, and then verify the data of each management unit.

| Check                       | Pass criterion and evidence                                                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Business scope and use      | There are no gaps or duplicates in the correspondence between the targets in the catalog and the list, the six standard columns are filled in, and the uses lead to the issues and expected value in the overview                                                              |
| Boundaries and dependencies | The sets of targets in the list and in the responsibility for updates match, and the authoritative sources, generation sources, persons in charge, and constraints do not contradict the definitions in the BDD and other documents referred to                                |
| Data and operation          | For each management unit, the verification target, the applicable schema or manual check criteria, the check command or procedure, the expected result, and the response on failure can be referred to, and the results of execution and comparison match the expected results |

For schema validation of the referenced data, use the procedure defined by the authoritative source, and leave the targets and results in the execution record together with the manual comparison. On failure, return it to the person in charge for correction and check it again, and do not treat what is unresolved as passed.

### 5.5. Unresolved matters, changes, and publication decisions

- For undecided management boundaries, levels of detail, and responsibility for updates, and for gaps or contradictions in the basis, show the open question, the business impact, and the interim handling in “Matters to confirm and impact of changes”.
- When a name, use, or level of detail changes, identify the impact on the BDD, CCD, glossary, process specifications, and SLD; the schemas, types, generation processing, and commands; and the acceptance criteria of the documents that refer to it and the existing records.

## 6. Writing guidance

Make the decisions for each section by the following criteria. The higher-level documents are the authoritative sources for common matters, and the short texts in the good examples show only the points of decision.

| Target section                                                 | Decision criterion                                                                                                                      | Good example                                                                                                                                                                                                                   | Bad example                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Overview                                                       | The intended audience, the impact of leaving the issue unaddressed, the expected decision, and the reasons for the boundaries are clear | “To prevent missed updates when the person in charge changes, the BA checks the responsibility for updating the sales record. For inventory, refer to the definition of another domain”                                        | Only “List the data”, or omitting targets without a basis                            |
| Conceptual data store list                                     | The representative information, update trigger, smallest unit, and use can be distinguished                                             | “Sales ledger / Sales, checkout / Sale date, amount / Event (at checkout finalization) / Per sales transaction / Check of sales by the shop owner”                                                                             | “SalesTbl / Sales / All fields / As needed / Per data / Management”                  |
| Authoritative-source categories and responsibility for updates | The source of updates, the references, the persons in charge, and the handling allowed are clear                                        | “The sales summary is regenerated daily from the sales ledger. OPS generates it, and the BA checks that it matches the ledger. Do not correct the summary directly”                                                            | “The system updates it appropriately”                                                |
| Related specifications and verification                        | The references, what is compared, and pass or fail can be traced                                                                        | “Show the document ID of the BDD that corresponds to the sales ledger and the verification procedure, and check that the level of detail of transactions matches and that there are 0 validation errors”                       | Only “It must be consistent with the BDD and so on”                                  |
| Matters to confirm and impact of changes                       | The undecided open question, the interim handling, and the management units to correct when it is decided are clear                     | “A change to the level of detail of the sales record is undecided. Keep the current level of detail, and after the decision revise the generation source of the daily summary and the criteria for comparing existing records” | “Details at a later date”, or finalizing a summary with an undecided level of detail |

If the correspondence between a business name and a formal identifier is needed, add it briefly at the first appearance of the name, or refer to the authoritative source. Only when the physical name must be shown independently, add the optional `physicalName` column after the six standard columns, and use the notation of the existing authoritative source. Do not convert the spelling or naming conventions for the CDSD.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                     | Reason                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Representing what is managed only by an abbreviation or physical name, without showing its business meaning or where it is defined                                                     | Because the people in charge of the business cannot tell what is managed, and cannot trace where it is defined                                       |
| Excluding a target in the catalog without writing it down, or treating an undecided level of detail or responsibility for updates as decided                                           | Because the omission goes unnoticed, and subsequent design proceeds on boundaries that have not been decided                                         |
| Duplicating all fields, types, allowed values, status transitions, command syntax, or detailed paths from the authoritative source and maintaining them twice                          | Because it duplicates the maintenance of the authoritative source                                                                                    |
| Confusing derived or reference information with an authoritative source, and passing it to subsequent design while the generation source or the person in charge of updates is unknown | Because information that should be regenerated is edited directly, and when an inconsistency occurs, what to correct and who corrects it are unknown |
