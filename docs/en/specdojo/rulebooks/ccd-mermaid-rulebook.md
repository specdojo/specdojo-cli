---
specdojo:
  id: specdojo:ccd-mermaid-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:ccd-sample
  template: specdojo:ccd-mermaid-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 78f7ecb0949ba6d32f6f4e57168e91c2ce3e823c76c34d01a88a647ace585e95
    date: "2026-12-29"
---

# Conceptual Class Diagram (CCD) Rulebook Using Mermaid

These rules define the content requirements and decision criteria for the conceptual class diagram (CCD) used in business analysis and requirements definition.
They are for creating a conceptual model that shows primary keys and associations with `classDiagram` in Mermaid and can be compared with the business data dictionary (BDD).

## 1. General policy

- It is required that the meaning of the target concepts and associations can be agreed on in business terms, and that the diagram can be used as input to design and consistency verification.
- Make the primary key (PK) the only attribute of a class, and leave the other attributes to the BDD.
- The diagram shows the relationship type, role name, and multiplicity, and the body adds their business basis and the conditions that must hold. Do not place explanations that merely trace the lines in sentences.
- Define the target domain and the point in time that the diagram covers, such as the initial state or after finalization. When the required number differs by state even for the same relationship, distinguish the conditions of application in the body.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business verification of the deliverable.

## 2. Position in the documentation

CCD covers the data model of the business specifications; the BDD ([[specdojo:bdd-rulebook|Business Data Dictionary Rulebook]]) is the authoritative source for the business meaning of attributes, and the schemas, type definitions, and references that the BDD refers to are the authoritative sources for the details of values, types, and structures. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for common matters of location and naming.

## 3. File naming and IDs

- Make the filename `ccd-<term>.md`, and make `<term>` a kebab-case name that represents the target business domain (e.g. `ccd-project-planning.md`).
- Make the document ID of a project deliverable `<project-id>:ccd-<term>`, and make it correspond to the filename of the same subject.
- Follow the path declared in the deliverable catalog for the location. The classification in the catalog is `kind: work`, and the deliverable type is `data`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                     | Required | Description                                                                                                                                                                                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `data`                                                                    | Yes      | Represents a conceptual class diagram                                                                                                                                                                                                                                                                                                                                              |
| `rulebook` | `specdojo:ccd-mermaid-rulebook`                                           | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                                                                                                   |
| `based_on` | Created dictionaries that were actually read and used as the direct basis | Optional | When there is a catalog, limit it to those within the transitive closure of `depends_on`, and do not add dictionaries that have not been created or mere candidates for reference. It may be omitted if there is no direct basis. Place the dependencies of the deliverable in `depends_on` of the catalog, and do not use `based_on` as a substitute for the list of dependencies |

## 5. Content requirements

The following section structure is the standard for a CCD deliverable (`ccd-<term>.md`).

| Section number | Section title                           | Required    | Content and acceptance criteria                                                                                                                                                                                                                                                  |
| -------------- | --------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1              | Purpose and scope of application        | Required    | Shows the purpose of use, the target domain and what is out of scope, and the point in time covered. The authoritative sources for the domain boundaries and rules can be referred to                                                                                            |
| 2              | Conceptual class diagram                | Required    | Shows the concepts, primary keys, and associations in a Mermaid `classDiagram`. Points that would be misunderstood from the diagram alone, such as inherited keys and abstract concepts, must be supplemented briefly                                                            |
| 3              | Associations and basis for multiplicity | Required    | Covers all associations in the diagram in a table, and can explain the required numbers at both ends, the relationship type, and the role name from business reasons                                                                                                             |
| 4              | Referenced business data dictionaries   | Required    | Shows the correspondence between all entities and the dictionaries, and the corresponding name and identification range of the primary keys. What has not been created is distinguished from what has not been compared                                                          |
| 5              | Unresolved matters                      | Conditional | Required when there are dictionaries that have not been created, insufficient basis, or contradictions between documents. Shows the open question, the impact and interim handling, and the places to correct on resolution. If there are none, omit the section or write “None” |

## 6. Writing guidance

### 6.1. Purpose and scope of application

| Decision criterion                                          | Good example                                                                                                                                        | Bad example                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Show who uses it for what decision                          | “Define the relationships between concepts so that the planning targets and work responsibilities are handed off when the person in charge changes” | Only “Put the data in a diagram”                                       |
| Distinguish the concepts included from what is out of scope | “Covers deliverable definitions; the deliverables themselves and execution records are out of scope”                                                | Make all related stored files classes                                  |
| Identify the point in time at which the multiplicity holds  | “Includes the state before expansion during startup”                                                                                                | Apply the required number after finalization also to the initial state |

### 6.2. Conceptual class diagram

#### 6.2.1. Classes and primary keys

- Make class names singular nouns in Japanese, and make them correspond to the logical names in the BDD (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]], also for the role names of lines). When placing an abstract concept, add which identification and associations it makes common, and whether it is an independent target of storage.
- Add `: PK` to each attribute line of the primary key, and separate a composite primary key into its component items. For a subclass that inherits its key from the parent, use an empty attribute block such as `class Candy {}`, and show where it is inherited from in the body or the dictionary correspondence table.
- Even with the same key structure, concepts may be made separate if their roles and their units of change and reference differ. Even for identifiers of the same name, if the range of uniqueness differs, include the necessary context in the key.

| Decision criterion                                               | Good example                                                                                                            | Bad example                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Represent the identification unit in business terms              | Write “Sale ID” and “Line number” each as a PK in the line item                                                         | Identify the line items of all sales by the line number alone   |
| Make it independent of the implementation structure              | Explain the planning element as a concept that makes the identification and dependencies of tasks and milestones common | Exclude a concept merely because there is no common stored file |
| Leave the definitions of individual attributes to the dictionary | Show only the primary key in the diagram, and refer to the BDD for the meaning of the name and unit price               | Write types, numbers of digits, and lists of enums in the class |

#### 6.2.2. Relationship types and role names

Use the following three types according to the case. Add a short role name in Japanese to every line, and add quoted multiplicities to both ends of parent-child and reference relationships.

| Relationship type and notation   | Criterion for choosing                                                        | Good example                                                    | Bad example                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Inheritance `Parent <\|-- Child` | The subconcept inherits the identification and properties of the superconcept | Place a “kind” relationship from product to candy               | Make a line item, which merely belongs to a slip, a subconcept of the slip                          |
| Parent-child `Parent *-- Child`  | The child holds only as part of the parent's business unit                    | A slip “consists of” line items                                 | Make it parent-child merely because they are stored in the same file                                |
| Reference `A --> B`              | Trace the referenced side as a separate management unit                       | Refer from the line item to the product as the “target product” | Assume that when the reference is removed from the structure, the referenced side is also discarded |

Distinguish the meanings of multiple associations between the same classes and of self-associations by role name. For example, “traces its filing source” and “requires completion of the preceding item” of a register item are separate associations. They cannot be distinguished by labels that are only “association” or “link”, or by expressions that infer the execution order from the filing source.

#### 6.2.3. Direction of the diagram

- The default is top to bottom; do not write `direction`, or make it `direction TB`. For inheritance and parent-child relationships, place the parent above and the child below.
- Use `direction LR` only when a chain of associations is long and is easier to read lined up horizontally, and write the reason in the body immediately after the diagram.
- When the diagram cannot be read because lines cross or overlap, reorder the class declarations and associations before changing the direction.

| Decision criterion                            | Good example                                                                                                        | Bad example                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Align with the default direction              | Do not write `direction`, and place candy and toy below the product                                                 | Use `direction LR` without writing the reason                                         |
| Show the reason for the exception in the body | Write immediately after the diagram “LR is used because the chain of processes is long and does not fit vertically” | The direction differs from diagram to diagram, and the reader cannot trace the reason |

### 6.3. Associations and basis for multiplicity

The association table has the following columns. Also provide one row for each role name for associations with the same starting point and destination.

| Column                                     | Information for the decision to write                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Association (starting point - destination) | Match the class names and direction in the diagram                                                                                                            |
| Relationship type                          | Choice of inheritance, parent-child, or reference                                                                                                             |
| Multiplicity                               | Display in the order of the starting side and the destination side. For inheritance, use a notation that does not define a number, such as “—”                |
| Role name                                  | Match the label in the diagram, and identify associations between the same classes                                                                            |
| Business reason and basis                  | The reason the minimum and maximum numbers at both ends hold, states and exceptions, and, if necessary, a reference to the authoritative source for the rules |

| Decision criterion                                  | Good example                                                                                                                                                                    | Bad example                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The constraints at both ends can be explained       | “A line item always points to one product. There are products that have not been sold and multiple line items that handle the same product, so the line item side is 0 or more” | Only “Because it is many-to-one”                                                             |
| Show differences in the minimum number by state     | “A slip may have 0 line items when saved temporarily. At finalization, 1 or more is separately required”                                                                        | Use `0..*` without a reason, or force `1..*` also on temporary saving                        |
| Check optional correspondences from both directions | “Both ends are `0..1` because the period before expansion after a strategy is created and existing tracks without a strategy are both allowed”                                  | Say “There is one corresponding strategy” and do not explain that the other side is optional |

Add to this section the consistency conditions that lines alone cannot show, such as the range of uniqueness, the existence of the reference, and whether cycles are allowed. Refer to the authoritative source for rules of each business, such as the prohibition of cycles in preceding dependencies, and do not uniformly prohibit all self-associations.

### 6.4. Referenced business data dictionaries

- The correspondence table has “Entity”, “Correspondence of the primary key”, and “Referenced business data dictionary”. Subconcepts that inherit their key may be written together, and it is required that all classes in the diagram can be compared.
- In the correspondence of keys, show the field names in the BDD and the identification range, such as the whole, within the project, or inside the parent. Do not omit the correspondence when the Japanese name in the diagram differs from the physical name in the dictionary.
- Show dictionaries that have been created with a wikilink that uses the ID in the metadata of the reference as is, and dictionaries that have not been created with the planned ID in code notation and “not created”. Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for which ID to use. Do not use dictionaries that have not been created or read as a confirmed basis.

| Decision criterion                                 | Good example                                                                                                            | Bad example                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The identification range can be traced             | “A deliverable definition is identified by the identifier of the project and `local_id`”                                | A description that reads as if `local_id` were unique across all projects                  |
| Treat what has not been created as not compared    | Add “not created” to the planned ID, and leave the conditions for comparison in the unresolved matters                  | Link to a dictionary that does not exist, and assert that the attributes match             |
| Keep a single authoritative source for definitions | Show only the corresponding names, and leave the meaning and allowed values of attributes to the BDD and its references | Copy the list of keys, syntax, and constraints of the schema into the correspondence table |

### 6.5. Unresolved matters

| Decision criterion                                              | Good example                                                                                                                                     | Bad example                                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Narrow down the missing basis and its impact                    | “The key correspondence with the dictionary that has not been created has not been compared. Add nothing other than primary keys to the diagram” | Hide what is missing and say “Everything is consistent”                                                                 |
| Show the places to correct on resolution                        | “After the dictionary is created, compare the names and identification ranges, and correct the correspondence table and the association table”   | Only “Check later”                                                                                                      |
| Distinguish contradictions, unconfirmed matters, and deviations | Show the document IDs and the conflicting descriptions, and write the basis for what is adopted at present and the conditions for confirmation   | Assert a match with or deviation from the whole implementation although only the command entry points were investigated |

Distinguish premises and decisions that are not finalized with the common labels (`_ASSUMPTION_` and `_UNDECIDED_`). Reflect resolved open questions in the body, and do not keep them as unresolved matters.

### 6.6. Comparing for consistency and checking at revision

Judge the business validity of keys and multiplicities with the following comparison, not with syntax checks.

- Compare all classes in the diagram with the dictionary correspondence table, and all associations with the basis table, and confirm that the names, directions, types, role names, and multiplicities match. Read the multiplicity from both directions, and check the minimum number and upper limit against the business conditions.
- When the keys or identification ranges of the BDD, the business flow, or the business rules change, check the basis of the corresponding classes and associations again. When comparing with the implementation, record the range that was checked separately from the missing basis.

## 7. Prohibited content

| Prohibited content                                                                                                                                | Reason                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writing attributes other than the primary key (general attributes such as names, amounts, dates, and statuses)                                    | Because attributes other than the primary key are left to the BDD                                                                                           |
| Writing methods, types, and visibility (operations such as `calculateTotal()`, and marks and types such as `+`, `-`, `#`, `string`, and `number`) | Because they are implementation-dependent notations                                                                                                         |
| Writing system management columns such as `created_at` and `is_deleted`, or making DTOs classes                                                   | -                                                                                                                                                           |
| Restating the values, syntax, and structures of schemas and references                                                                            | Because the schemas, type definitions, and references that the BDD refers to are the authoritative sources for the details of values, types, and structures |
| Not writing a role name, or using labels that are only “relationship” or “link”                                                                   | Because associations between the same classes can no longer be distinguished by role name                                                                   |
| Omitting the multiplicity in parent-child and reference relationships, or adding a multiplicity to inheritance                                    | -                                                                                                                                                           |
| Getting the direction of `Parent <\|-- Child` wrong, or having three or more levels of inheritance                                                | -                                                                                                                                                           |
