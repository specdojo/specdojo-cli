---
specdojo:
  id: specdojo:bdd-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  target_format: yaml
  recipe: not-needed
  sample: specdojo:bdd-sample
  template: specdojo:bdd-template
  translated_from:
    locale: ja
    source_hash: 7c7f9711342166526908caecb4ed0641f274ab3c943db0a8e43e70706d508ae8
    date: "2026-12-29"
---

# Business Data Dictionary Rulebook

These rules define the criteria for describing the meaning of business management units and items in a business data dictionary (BDD).

## 1. General policy

- **Scope of application**: The target is `bdd-*.yaml` used in business analysis, requirements definition, and design.
- **Avoiding duplication of the implementation**: Rather than restating implementation details, for entities that have a schema or implementation (TypeScript type), refer to it as the authoritative source, and in the business data dictionary focus on describing the business meaning that cannot be read from the schema (such as the business definition of a field and the business status that an enum value represents).
- **Done criteria**: “Content requirements” are met, and both the machine validation and the manual comparison in “Steps for verifying the deliverable” are complete. Do not judge business correctness from the success of commands alone.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.
- **Range affected by changes**: Check the validation schema of BDD, the deliverable catalog, the referenced schemas and type definitions, the glossary, the CCD, and the authoritative sources for statuses and business rules. Check the change to the authoritative source and the consistency of the business annotations separately.

## 2. Position in the documentation

- **Deliverable type**: These rules apply to deliverables of `type: data` (`type` as deliverable metadata is fixed to `data`, and is distinguished from the `type` that represents the data type of each field).
- **Dependency on the authoritative source for machine validation**: `docs/specdojo/schemas/v1/bdd.schema.yaml` is the authoritative source for the structure, types, and regular expressions of the YAML. This document covers the use of each key and the business decisions; refer to the schema for the details of the syntax.
- **Division with adjacent specifications**: Refer to the glossary for terms, the CCD for relationships between management units, and the respective authoritative sources for status transitions and business rules. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for location and naming.

## 3. File naming and IDs

### 3.1. ID conventions

- For `id`, use a unique ID that conforms to the constraints of `bdd.schema.yaml`.
  - Project deliverables: `<project-id>:bdd-<name>` (e.g. `prj-0001:bdd-project-config`)
  - Deliverables bundled with SpecDojo: `specdojo:bdd-<name>` (e.g. `specdojo:bdd-sample`)
  - Unqualified ID: `bdd-<name>`

### 3.2. File naming conventions

- **Directory**: Place the business data dictionaries of a project directly under the `base_path` of the deliverable catalog (normally `docs/ja/product/010-business-specs/020-data-model/`).
- **File format**: Manage them in YAML format (`.yaml`).
- **Filename**: Make it `bdd-<term>.yaml` (lowercase kebab-case) (e.g. `bdd-project-config.yaml`, `bdd-payment.yaml`).

## 4. Frontmatter fields

Because this is standalone YAML, place the metadata at the root, and do not enclose it in the `specdojo:` wrapper for Markdown or in `---`. Follow the Document Metadata Standard for the common meanings, and `bdd.schema.yaml` for the details of the allowed keys and types.

| Field        | Value                            | Required | Description                                                           |
| ------------ | -------------------------------- | -------- | --------------------------------------------------------------------- |
| `id`         | `bdd-...`                        | Yes      | Data dictionary ID                                                    |
| `type`       | `data`                           | Yes      | Deliverable type (fixed)                                              |
| `title`      | Display name                     | Yes      | Display name that makes the target business and management unit clear |
| `status`     | `draft` / `ready` / `deprecated` | Yes      | Status                                                                |
| `rulebook`   | `specdojo:bdd-rulebook`          | Yes      | Rules it conforms to                                                  |
| `supersedes` | Array of old IDs                 | Optional | Replacement relationship                                              |

## 5. Content requirements

- `# yaml-language-server: $schema=<relative-path>` is required as a comment at the beginning of the file. The path must be resolved relative to the directory of the output YAML file and point to `docs/specdojo/schemas/v1/bdd.schema.yaml`, which is for validating BDD. Its use differs from the schema of the business entity that `schema_ref` points to.
- For example, in `docs/ja/product/010-business-specs/020-data-model/bdd-payment.yaml`, make it `# yaml-language-server: $schema=../../../../specdojo/schemas/v1/bdd.schema.yaml`. Do not copy this relative path as is to another location.
- Place one or more entities in the required root key `entities`. The management boundary of the entities and the reason for selecting the fields to annotate must be clear from the descriptions.

### 5.1. Structure of entities

Define the following sub-items for each entity.

| Sub-item           | Description                                                                                                   | Required    |
| ------------------ | ------------------------------------------------------------------------------------------------------------- | ----------- |
| `logical_name`     | Business logical name (singular noun in Japanese)                                                             | Yes         |
| `physical_name`    | DB-compatible physical name (`lower_snake_case`)                                                              | Yes         |
| `description`      | Description and role of the business data entity                                                              | Optional    |
| `schema_ref`       | Path of the reference to the authoritative schema (such as JSON Schema / YAML Schema)                         | Optional    |
| `type_ref`         | Path of the reference to the authoritative type definition (such as TypeScript, e.g. `src/types/xxx.ts#Type`) | Optional    |
| `glossary_term_id` | Term ID in the glossary (`tm-...`)                                                                            | Optional    |
| `related_terms`    | List of related term IDs                                                                                      | Optional    |
| `key_fields`       | Key fields (list of `physical_name`)                                                                          | Yes         |
| `fields`           | List of business data fields (required in a standalone definition, optional when a reference is used)         | Conditional |

Note: `schema_ref` and `type_ref` cannot be specified at the same time. When neither is specified (standalone definition), the definition of `fields` is required.

### 5.2. Structure of fields

Define the following sub-items for each field.

| Sub-item                  | Description                                                                                                                | Required    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `logical_name`            | Business logical name (singular noun in Japanese)                                                                          | Yes         |
| `physical_name`           | DB-compatible physical name (`lower_snake_case`)                                                                           | Yes         |
| `glossary_term_id`        | Term ID in the glossary (`tm-...`)                                                                                         | Optional    |
| `type`                    | Data type (`integer` / `string` / `boolean` / `date` / `datetime` / `enum` / `money`; required in a standalone definition) | Conditional |
| `description`             | Business description and role of the field                                                                                 | Optional    |
| `unit`                    | Unit (when applicable, e.g. yen, pieces, kg)                                                                               | Optional    |
| `constraints`             | Constraints on the field (in a standalone definition)                                                                      | Optional    |
| `example`                 | Example value of the field                                                                                                 | Optional    |
| `allowed_values`          | List of allowed values (simple enumeration; for `type: enum` or when defining statuses)                                    | Conditional |
| `allowed_values_detailed` | List of allowed values and business labels (detailed enumeration; for `type: enum` or when defining statuses)              | Conditional |

Note: When `type: enum` is specified, or when the allowed values of a business status are defined in an entity that refers to a schema or type, exactly one of `allowed_values` and `allowed_values_detailed` is required.
Note: In an entity with `schema_ref` or `type_ref` specified, omit `type` and `constraints` because they are defined in the reference, and describe only the business meaning (`description` and `allowed_values_detailed`).

### 5.3. Structure of constraints

When stating constraints in a standalone definition, use the following sub-items.

| Sub-item   | Description                              | Required |
| ---------- | ---------------------------------------- | -------- |
| `required` | Whether input is required (true / false) | Optional |
| `unique`   | Uniqueness constraint (true / false)     | Optional |
| `min`      | Minimum value                            | Optional |
| `max`      | Maximum value                            | Optional |
| `pattern`  | Regular expression pattern               | Optional |

## 6. Writing guidance

### 6.1. Basic policy for descriptions

Write metadata, entities, and fields according to the following criteria.

| Target                                          | Decision criterion                                                                  | Good example                                                                                                                  | Bad example                                                                         |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Metadata                                        | The target can be identified from the ID and display name                           | `bdd-register-entry`, Business Data Dictionary (Register Ticket)                                                              | The title is only “Data definition” and the target is unclear                       |
| Description of an entity                        | The management unit, range, and boundary with other authoritative sources are clear | “Work and issues tracked individually in the register. Refer to the status definition for status transitions”                 | Only “Information on register items”, or a copy of the status transition table      |
| Description of a field                          | The meaning used for business decisions and the concepts to distinguish are clear   | “Document maturity. A basis for decisions separate from the item status, which represents the progress of the response”       | Only “Status” or “String”                                                           |
| Units and constraints in standalone definitions | Define only conditions that have a business basis                                   | Make the unit of the quantity “pieces”, and define the lower limit of the quantity available to order from the business rules | Set an upper limit without a basis, or write the constraints of the reference again |

### 6.2. References to schemas and implementations, and selection criteria

Select the form in which an entity is defined from the following three, according to how the specification of the target data is managed.

#### 6.2.1. Entities that have a schema (schema reference: `schema_ref`)

- **Selection criterion**: Choose this when a JSON Schema / YAML Schema / OpenAPI specification of the target entity already exists and is managed as the authoritative source for the physical structure and constraints.
- **Writing rules**:
  - In `schema_ref`, state the file path of the authoritative schema (e.g. `schemas/payment.schema.yaml`) or a pointer (e.g. `schemas/order.schema.yaml#/$defs/Payment`).
  - In `fields`, write only the business meaning that cannot be read from the schema (such as the business definition of a field, and the business status transitions and branches in business rules that an enum value represents).
  - Never repeat constraints already defined in the schema, such as the data type (`type`), required (`required`), minimum / maximum (`min` / `max`), and pattern (`pattern`).
- **Good example**: Show the authoritative source for payments with `schema_ref`, and explain in the annotation of the status field “A status in which receipt of the payment has been confirmed and which can be used for the shipping decision”.
- **Bad example**: Copy `type: string` and `constraints.required: true`, which are already defined in the authoritative source, and leave the description at “String”.

#### 6.2.2. Selection criteria for entities without a schema (standalone definition vs TypeScript type reference)

For an entity without a schema, choose one of the following according to the development phase and where the authoritative source is.

| Method                                     | Selection criterion                                                                                                                                                                                                                             | Writing rules                                                                                                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Standalone definition**                  | Choose this in the early phase of planning and needs analysis when implementation (code or DB) has not started, or when you want to independently define a pure domain concept model that does not depend on a specific implementation language | Define the physical and logical specifications, such as `type`, `constraints`, and `example`, directly in `fields`.                                                       |
| **TypeScript type reference (`type_ref`)** | Choose this when an `interface` or `type` is already implemented and operated in TypeScript as the authoritative source, and you organize the business specifications of internal models or setting values that have no JSON Schema             | State the path of the type definition (e.g. `src/types/xxx.ts#Type`) in `type_ref`, and describe in `fields` only the business meaning that cannot be read from the code. |

- **Good example**: Define the quantity of a product before implementation as `type: integer` and `unit: pieces` in a standalone definition. For internal transactions whose type has become the authoritative source, show `type_ref` and annotate only the business categories.
- **Bad example**: Define the same type in a standalone definition without looking for an authoritative source that exists, or add `type_ref` by guessing to a field that has no type.

### 6.3. Guidelines for naming and references

- Make logical names singular nouns in Japanese (e.g. the Japanese words for “product” and “payment”). In a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]].
- For physical names (`physical_name`), use `lower_snake_case` for both entities and fields (e.g. `product_code`, `credit_balance`, `payment_status`).
- When mapping to a lowerCamelCase name in the reference, check the conversion in both directions. When the definition in the reference is nested, identify the target position with a pointer or description, and distinguish it from other fields of the same name.
- Specify `physical_name` in `key_fields`.
- Make `glossary_term_id` match exactly an ID defined in the glossary (`tm-...`).
- `schema_ref` / `type_ref` show a path that can be followed from the repository root and the target definition. Check the list of keys in the reference; `fields` may be limited to the fields that need business annotations.
- **Good example**: `key_fields: [product_code]` corresponds to the actual identifying field, and `glossary_term_id: tm-product-code` exists in the target glossary.
- **Bad example**: Specify a logical name in `key_fields`, treat a derived value for display as a storage key, or guess from the name that a term ID exists.

When the reference is revised, identify changes in locations, fields, keys, and enums, and compare the reference paths, physical names, keys, allowed values, and business annotations. When the glossary or CCD changes, synchronize the logical names and term references. Leave the open question and impact for unresolved correspondences, and do not accept the dictionary until “Steps for verifying the deliverable” are satisfied.

- **Retiring a field in a standalone definition**: Do not delete it directly; show the reason for deprecation and the alternative field in `description`, and set a transition period.
- **Fields already deleted in the reference**: Remove them from `fields`, and move aside the reason for deprecation, the alternative, the time of deletion, and the old annotation to the `description` of the entity or an annotation note. If they need to be kept during the transition, fix `schema_ref` / `type_ref` to a compatible version from before the deletion (tag, commit, or path of a stable version), and at the end of the transition switch to the latest version and move the annotations aside out of `fields`.

### 6.4. How to describe enums and business statuses

- For enum fields and fields with status transitions, always state the allowed values.
- Choose the description method according to the use:
  - **Simple enumeration (`allowed_values`)**: When the meaning is self-evident from the name of the value itself (e.g. `allowed_values: [PENDING, PAID, CANCELED]`).
  - **Detailed enumeration (`allowed_values_detailed`)**: When stating the business status that each value represents or its display name on screens (specify `value` and `label`). When defining the business meaning of statuses in an entity that refers to a schema, use detailed enumeration as a rule.
- **Decision criterion**: Leave the detailed syntax of values and the transition conditions to the authoritative source, and in the dictionary use a level of detail at which the correspondence between values and business meanings can be confirmed. Map them to the enum values of the reference without omissions or additions, and do not substitute labels for values.
- **Good example**: Map `label: Payment confirmed` to `value: PAID`. Refer from the description to the authoritative source for status transitions and approval conditions.
- **Bad example**: Write both `allowed_values` and `allowed_values_detailed` for the same field, add a value that is not in the reference, or copy the specification of status transitions into the dictionary.

### 6.5. Steps for verifying the deliverable

Judge a business data dictionary YAML that has been created or revised by the machine validation of the BDD structure and the manual comparison of the business requirements. Record the target file, the authoritative sources referenced, and each verification result.

#### 6.5.1. Individual structure validation

```bash
npx specdojo-docs-lint yaml-schema --schema docs/specdojo/schemas/v1/bdd.schema.yaml --data <target-yaml-file-path>
```

- **Pass criterion**: The target file is displayed as `valid`, and the exit code is 0.
- **Limits of the validation**: `bdd.schema.yaml` does not guarantee that `type` is present in each field of a standalone definition, that the enumeration methods are mutually exclusive, that meanings, values, and keys match the reference, or that term references resolve. Judge these with the following manual comparison.

#### 6.5.2. Manual comparison of business requirements and reference consistency

Map the target items to their definition positions in the authoritative source, and check the following pass criteria one by one. For rows that do not apply, record the form of the target and the reason.

| What is checked                  | Pass criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Evidence to keep                                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Standalone definition            | All fields have `type`, and the units, constraints, and example values do not contradict the business meaning                                                                                                                                                                                                                                                                                                                                                                     | Entities and fields, and the results of the check                                                                                  |
| Enums and business statuses      | The target field has a non-empty enumeration in only one method. In a detailed enumeration, `value` is not duplicated, and each label makes the business meaning identifiable                                                                                                                                                                                                                                                                                                     | Fields, methods, and the results of checking the values and meanings                                                               |
| Glossary and CCD                 | Every `glossary_term_id` of the entities and fields and every `related_terms` exists among the term IDs of the target glossary, and the logical names and meanings are consistent with the glossary and CCD                                                                                                                                                                                                                                                                       | IDs of the target glossary and CCD, and the places compared. If there is no such document, the reason                              |
| Fields and keys                  | In a standalone definition, every element of `key_fields` exists in `fields`. In a reference type, the referenced file and target definition exist, and every annotated field and key corresponds to an actual item in the authoritative source (for fields deleted upstream, the legacy annotation has been moved aside out of `fields` or the reference has been fixed to a compatible version). In both cases, the identification meaning as a single or composite key matches | Target definition, the correspondence between keys and fields, and evidence of moving the annotations aside or pinning the version |
| Allowed values of the reference  | There are no omissions or additions between the enum values of the reference and the enumeration in the dictionary, and the business labels match the meaning of each value                                                                                                                                                                                                                                                                                                       | Fields, definition positions in the reference, and the correspondence for each value                                               |
| Preventing duplicate maintenance | `type` / `constraints` are not restated in `fields` of a reference type, and it has only the annotations needed for business decisions. Status transitions and approval conditions refer to the authoritative source                                                                                                                                                                                                                                                              | Selection of annotations and whether there is duplication                                                                          |

- **Good example of a judgment**: In addition to the success of the structure validation, record a pass after mapping term IDs, keys, and enum values to the places in the authoritative source.
- **Bad example of a judgment**: Judge that the references and business annotations of the dictionary are also consistent merely from exit code 0 of `validate:schema`.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                                                                                                                                                                                                                                                               | Reason                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Do not include technical attributes (such as `created_at`, `updated_at`, and `deleted_at`), except when an audit trail, expiration management, or generation management is explicitly demanded as a business requirement and the product owner (PO) or architect (ARC) has permitted it. When including them as an exception, state the business necessity (such as legal or audit requirements) in the description of the field (`description`) | To avoid adding technical attributes without permission                       |
| Restating the data types and constraints of the authoritative source in `fields` of a reference-type entity (see “Preventing duplicate maintenance”)                                                                                                                                                                                                                                                                                             | To avoid duplicate maintenance with the schema and implementation definitions |
| Writing an identifier that consists only of letters and digits in a logical name (`logical_name`), or using Japanese or a notation other than `lower_snake_case` (such as UpperCamelCase, kebab-case, or mixed spaces) in a physical name (`physical_name`)                                                                                                                                                                                      | To avoid mixing languages and irregular naming                                |
| Using names or abbreviations that differ from the terms and IDs defined in the glossary or CCD                                                                                                                                                                                                                                                                                                                                                   | To avoid inconsistency with the glossary and CCD                              |
