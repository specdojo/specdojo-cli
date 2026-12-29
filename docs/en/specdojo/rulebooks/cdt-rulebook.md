---
specdojo:
  id: specdojo:cdt-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  recipe: not-needed
  sample: specdojo:cdt-sample
  template: specdojo:cdt-template
  supersedes:
    - specdojo:cld-rulebook
  translated_from:
    locale: ja
    source_hash: fe7cafc4e6b38e33fe2506ebcd92dfc942d424fbefcec668c78504393c3409e4
    date: "2026-12-29"
---

# Code Table Rulebook

A code table (CDT) takes the schema, implementation, and references as the authoritative sources, and adds the conditions for selecting values and the decision boundaries that cannot be read from them.

## 1. General policy

- **Purpose and scope of application**: Describe in Markdown the classifications used for BDD attributes, screen choices, and aggregation axes, and make clear what they target and what their users decide.
- **Reference to the authoritative source**: Follow “Classification definition” for how to choose the authoritative source of the allowed values, and “Requirements for the business meaning and use of values” for the content of each definition method.
- **Done criteria**: “Content requirements” are met, and “Verification of the deliverable” can confirm the correspondence with the authoritative source, the decision boundaries, and the consistency with the consumers.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation and term definitions

- **Responsibility of the deliverable**: The CDT is responsible for how to choose a classification. Leave attributes to the BDD, word meanings to the glossary, display and operation to the UI specification, and detailed business rules, status transitions, and approval to the corresponding specifications.
- **Classification type**: A business classification is a division for business decisions; a coding scheme is an identification system for systems and external integration; a dynamic classification is a division whose values users add and remove during operation. Do not decide the type or the management method by the number of values alone.
- **Standalone definition**: A method in which the CDT itself defines a business division whose values are not defined in the implementation. Do not use it as a substitute when an existing authoritative source cannot be read.

## 3. File naming and IDs

- **ID**: `cdt-<term>` as a product document (e.g. `cdt-register-type`). Make `<term>` lowercase kebab-case that represents the subject of the classification.
- **Filename and location**: `cdt-<term>.md`. Follow `base_path` and `path` in the deliverable catalog and the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- **Document title (H1)**: Show the subject of the classification (e.g. `# Code table (types of register items)`).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field               | Value                   | Required | Description                      |
| ------------------- | ----------------------- | -------- | -------------------------------- |
| `specdojo.type`     | `data`                  | Yes      | Represents a code table          |
| `specdojo.rulebook` | `specdojo:cdt-rulebook` | Yes      | Declares the ID of this rulebook |

Do not add fields specific to the CDT. `schema_ref` and `type_ref` are notations for the field in the body that refers to the authoritative source, and are not frontmatter fields.

## 5. Content requirements

Use the following sections as the basis of the body.

| Section title                             | Required | Purpose and content requirements                                                                                                                                                                                           |
| ----------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                  | Yes      | Shows the business purpose, the target entity, the scope of application, and who uses the classification for which decision                                                                                                |
| Classification definition                 | Yes      | Identifies in a table the target entity, the name of the classification definition, the type, the reference to the authoritative source, and the description                                                               |
| Business meaning and use of values        | Yes      | Shows the selection conditions and boundaries, or the management conventions, according to the method: with reference to an authoritative source, standalone, or dynamic classification                                    |
| Relationships with related specifications | Optional | Shows the references to the BDD, screens, business rules, status definitions, and so on, and the consumers of the classification and the impact of changes. May be omitted if this is clear from the overview or elsewhere |

### 5.1. Requirements for the classification definition

Place the following items in the two columns “Item to define” and “Content”. When there are multiple classification axes, map a definition and a description to each axis.

| Item to define                               | Content                                                                                                                                                                                |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target entity                                | The business target that is classified. When it is in the BDD, match the logical name and the physical name                                                                            |
| Name of the classification definition        | The logical name and the attribute name that represent the classification axis. Do not substitute the entity name alone                                                                |
| Type                                         | One of business classification, coding scheme, or dynamic classification                                                                                                               |
| Reference to the authoritative source (SSOT) | The path of the schema and the position of the definition, the path and identifier of the type, the management source of the dynamic classification, or “None (standalone definition)” |
| Description                                  | The business decision made by this division, and its purpose                                                                                                                           |

### 5.2. Requirements for the business meaning and use of values

| Definition method                         | Required content                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| With reference to an authoritative source | Using the identifiers of the authoritative source as keys, describe the meaning, selection conditions, and boundaries of each value. Do not redefine the allowed values                             |
| Standalone                                | Define the values, classification names, display names, descriptions, and conditions that must hold. When the display names are the same as the classification names, state that                    |
| Dynamic classification                    | Show the management source, the permission to create and change values, the naming conventions, and the handling of deletion and archiving. Leave the attributes and reference structure to the BDD |

## 6. Writing guidance

The metadata standard and the documentation structure guide are the authoritative sources for common matters, and the glossary for word meanings. The following are partial examples that show the decision criteria.

### 6.1. Overview

- **Decision criterion**: Show who chooses what in which situation, and leave the decisions that are out of scope to the corresponding specifications.
- **Good example**: “Defines the classification with which the person who files an item tracks problems that have already occurred separately from concerns that have not occurred yet. See the status definition for status transitions.”
- **Bad example**: “Manage the classification of register items appropriately.” The purpose, the users, and the decision boundaries are unclear.

### 6.2. Classification definition

Check the referenced file and the position of the definition. Even when a schema and an implementation coexist, use only one of them as the authoritative source, and use the other for checking the correspondence.

| Reference method       | Selection criterion                                                                            | Good example of the field that refers to the authoritative source                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Schema reference       | The allowed values are managed in a schema                                                     | `schema_ref: docs/specdojo/schemas/v1/register-item-frontmatter.schema.yaml#/$defs/ItemType`                   |
| Type reference         | There is no schema, and the allowed values are managed by a type in the source code            | Show an existing path and type identifier in the form `type_ref: <path>#<TypeName>`                            |
| Standalone             | The division has no definition in the implementation, and people use it for business decisions | Write `None (standalone definition)`, and explain who decides on the division                                  |
| Dynamic classification | Users add and remove classification values during operation                                    | Refer to the BDD entity that is the management source, and show where the master that determines the values is |

- **Decision criterion**: Decide the classification type and the reference method separately. For a fixed classification, choose the method by whether there is an authoritative source; for a dynamic classification, refer to the management source.
- **Good example**: Write the name of the classification definition as “Type (`item_type`)”, and show `ItemType` in the schema as the authoritative source and the validation definition of the CLI as the place for checking the correspondence.
- **Bad example**: “Register item” or “See the source code” alone does not resolve the classification axis or the reference.

### 6.3. Business meaning and use of values

#### 6.3.1. With reference to an authoritative source

- **Decision criterion**: Each value of the authoritative source has a corresponding description, and values that are easily confused can be distinguished by conditions. Use the identifiers for the mapping.
- **Recommended table**: `Value` (identifier in the authoritative source), `Classification name` (business name that matches the BDD and the glossary), `Business meaning and use` (selection conditions and boundaries with neighboring values).
- **Good example**: “`issue` is a problem that has already occurred. For a concern that has not occurred yet, use `risk`.”
- **Bad example**: “`issue` is an issue, and `risk` is a risk.” Merely rephrasing the names does not make selection possible.

#### 6.3.2. Standalone definition

- **Decision criterion**: Because the CDT is the authoritative source, provide identifiable values and their conditions, and when conditions overlap, show the priority and the exceptions.
- **Recommended table**: `Value` (code), `Classification name` (formal name), `Display name` (name for users), `Description and condition that must hold` (selection conditions).
- **Good example**: “`experimental` / Experimental product / Trial: A category in which the shop representative tries handling a new product. Whether to make it a regular product is decided from its sales in the 30 days after receipt.”
- **Bad example**: “`experimental` / Other / Other: Use as appropriate.” The conditions of application and who decides cannot be identified.

#### 6.3.3. Dynamic classification

- **Decision criterion**: The permission to add and change values and the handling of existing references can be judged.
- **Good example**: “The shop representative adds tags. A tag that has been used is not deleted but archived, and only new assignment is stopped.” Refer to the BDD for the attribute definitions of the management source.
- **Bad example**: List the current tags as an enum in the BDD. Values added during operation cannot be represented.

### 6.4. Relationships with related specifications

- **Decision criterion**: Pair each referenced document with the attribute or decision that uses the classification. Leave the details of tax rates, status transitions, approval, and syntax to their respective authoritative sources.
- **Good example**: “Corresponds to `item_type` in the business data dictionary. See the status definition for the final status and the approver of each type.”
- **Bad example**: List only the names of related documents, or copy status transition tables or lists of CLI options. The usage relationship is not shown, or the content is maintained in duplicate with the authoritative source.

### 6.5. Verification of the deliverable

1. **References and correspondence**: Compare the file and definition position of the authoritative source with the description table. Each allowed value has a corresponding description with none missing or extra, and when validation values of the CLI or elsewhere are also listed, they are the same set as the authoritative source.
2. **Business decisions**: Apply boundary cases, and check that neighboring values can be told apart, that a standalone classification has no overlaps or gaps, and that the permissions and the keeping of references of a dynamic classification can be judged.
3. **Impact of changes**: Trace where the classification is used in the BDD, terms, screens, business rules, and related implementation, and check that there are no inconsistencies in meaning or display. Leave unresolved mismatches in the execution result as open questions with their impact.

## 7. Prohibited content

| Prohibited content                                                                                                                 | Reason                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Copying a list of values only, enum or union types, type constraints, command syntax, or status transition tables                  | The schema, implementation, and references are the authoritative sources |
| Settling the conditions with only a literal translation of the name or “choose appropriately”                                      | Merely rephrasing the name does not make it possible to select a value   |
| Making an unsupported guideline for the number of values a required condition for the classification type or the management method | -                                                                        |
| Turning a dynamic classification into a fixed enum                                                                                 | Values added during operation cannot be represented                      |
| Mixing in details of DDL, SQL, or internal functions that do not contribute to the business decisions of the classification        | They do not contribute to the business decisions of the classification   |
