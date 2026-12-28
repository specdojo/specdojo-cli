---
specdojo:
  id: specdojo:br-rulebook
  type: rulebook
  deliverable_type: rule
  status: draft
  target_format: markdown
  recipe: specdojo:br-recipe
  sample:
    - specdojo:br-sample
    - specdojo:kinuya-accounting-br-journal-mapping-sample
    - specdojo:kinuya-accounting-br-monthly-import-content-sample
    - specdojo:kinuya-accounting-br-receivable-check-sample
  template: specdojo:br-template
  translated_from:
    locale: ja
    source_hash: cbd320a57443a0bd604125978d1acc626cb3ab4c409c4353d465c8b1c036af49
    date: "2026-12-28"
---

# Business Rule Rulebook

These rules are for describing business decisions, constraints, and calculations as specifications that lead to the same result from the same inputs. They define a level of detail at which the people in charge of the business can judge validity and which can be handed off to implementation and test design.

## 1. General policy

- Cover one decision purpose in one document, and map applicability, conceptual inputs, decisions, outputs, and exceptions to one another.
- Inherit the business value from the higher-level documents, and write only the value that the decision in this document protects and the boundary of its application. The higher-level index or standard is the authoritative source for common matters.
- Define the business meaning of comparisons and calculations, and refer to the corresponding schema or reference for lists of setting values, syntax, and physical structures. Do not use implementation code as a substitute for the specification.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business verification of the deliverable.

## 2. Position in the documentation

BR is the authoritative source for decisions called from business processes. BPS defines the situations and steps in which they are applied, and BR defines the result for the inputs at that point. Delegate screen operations, storage methods, execution control, and test procedures to the deliverables responsible for each.

When there are multiple decision purposes that can be approved and changed independently, split the document. Do not split the input validation, calculations, and exceptions that complete the same decision merely because of the number of conditions.

## 3. File naming and IDs

- `br-<subject>.md`, which expresses the meaning of the decision, is recommended for the filename. Do not make serial numbers or the management numbers of a specific project mandatory.
- Follow the [[specdojo:id-and-file-naming-standard|ID and File Naming Standard]] for the deliverable ID, and use the `specdojo.id` of the referenced document as is in document references. Use `br-<subject>` for product documents and `<project-id>:br-<subject>` for project documents.
- Follow the deliverable catalog of the target project for the location. The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is the authoritative source for the common rules on directories and IDs.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and the [deliverable frontmatter schema](../../../specdojo/schemas/v1/deliverable-frontmatter.schema.yaml) are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                      | Required | Description                                                                                                                                                                                                                                          |
| ---------- | ---------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `rule`                                                     | Yes      | Represents a business decision                                                                                                                                                                                                                       |
| `rulebook` | `specdojo:br-rulebook`                                     | Yes      | Declares the main rulebook applied                                                                                                                                                                                                                   |
| `based_on` | Preceding deliverables that are the basis for the decision | Optional | When a dependency has not been created yet, also leave the unconfirmed range in the body, and do not treat its content as confirmed. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |
| `part_of`  | Parent rule                                                | Optional | Use only when the rule belongs to a parent rule                                                                                                                                                                                                      |

## 5. Content requirements

The content requirements are as follows. All are required; when no exception or unresolved matter applies, write “None” explicitly. The template declared in the frontmatter is the authoritative source for the order of headings, tables, and the skeleton of entry fields.

| Content                          | Condition that must hold                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                         | The purpose of the decision, its users, the business situations in which it applies, the premises, and what is out of scope are clear                                                                                         |
| Inputs                           | For every input used in the decision, the conceptual field, purpose of use, applicability, and missing-value handling are clear. This includes paths that use sources such as derived views                                   |
| Rules (decisions / calculations) | The order of application, conditions, results, and boundary values correspond. The priority among multiple conditions and the handling of ties and missing values are defined, and representative decision examples are given |
| Outputs                          | The meaning, unit or category, and consumer of normal results are clear. “No target” is distinguished from being unable to decide                                                                                             |
| Exceptions / abnormal cases      | The situation, whether the decision continues, whether there is a result, and who does what to recover are clear                                                                                                              |
| Notes / future issues            | The open question, downstream impact, interim handling, and basis needed to decide are written for each unresolved matter, and the inputs, rules, and decision examples that will reflect the decision are identified         |

## 6. Writing guidance

### 6.1. Overview

- Decision criterion: Which decision in which business situation the rule takes on is unambiguous and does not overlap with the responsibilities that are out of scope.
- Good example: “At the inventory check, decide whether the sellable quantity is below the reorder point. The order quantity and the approval of orders are out of scope”.
- Bad example: “Manage inventory appropriately”. Neither the result of the decision nor the responsibility boundary can be identified.

### 6.2. Inputs

- Decision criterion: All information that the conditional expressions and exceptions refer to can be traced, and optional and conditional inputs can be distinguished from required inputs. The expected result of every decision example can be derived solely from the range of the inputs written in the table (such as period, version, and status).
- The recommended columns are “Input / Conceptual data and field / Purpose of use / Applicability and missing-value handling”. Add the business unit and the point in time of comparison to numeric values. Delegate the details of value formats and enumerations to the authoritative source.
- Good example: “Receive the reserved quantity as a number of units and use it to calculate the sellable quantity. If it is not set, the decision cannot be made”.
- Bad example: “Refer to the full set of inventory data”. It is unclear which missing field affects the result.

### 6.3. Rules (decisions / calculations)

- Decision criterion: The same inputs never give more than one result. Define presence or absence for each field compared, and make clear the default values, how ties are settled, and the priority when conditions overlap.
- When the order is decided by strings, show the authoritative source of the collation method or a comparison rule that has been decided. Do not leave differences that depend on language or environment by writing only “dictionary order”. If it is undecided, send the candidates and the impact to the notes.
- The recommended columns of the decision examples are “Example / Inputs and premises / Applied rules / Expected result”. Include the cases that apply to the rule among normal, boundary, missing-value, and tie cases.
- Good example: “When the sellable quantity equals the reorder point, it is not a shortage”.
- Bad example: “If it is low, it is a shortage”. The quantities compared and the handling of equality are unclear. Also do not add pseudocode for the same processing as the body.

### 6.4. Outputs

- Decision criterion: The users can judge the meaning of the result and how to pass it to the next business activity, and do not mistake a value that has not been calculated for a normal value.
- Good example: “The shortage decision is ‘Shortage / No shortage’. For invalid input, return the invalid fields without returning a decision value”.
- Bad example: “Return a flag”. The meaning of true and false, the case where the decision cannot be made, and the consumer are unclear.

### 6.5. Exceptions / abnormal cases

- Decision criterion: Separate the situations that apply, such as missing inputs, contradictory values, and failed external references, and distinguish them from a normal absence of targets. Also decide the handling when exceptions overlap. If corrections are sent to the next cycle, also decide the handling at a boundary where the next cycle cannot be used, such as the end of the fiscal year.
- The recommended columns are “ID / Situation / Handling / User's next action”. If a substitute value or a substitute order is used, identify which part of the normal rules it replaces.
- Good example: “If the reorder point is not set, do not decide. Decide again after the shop representative registers the reorder point”.
- Bad example: “Output a log on error”. It cannot be judged whether the business continues or whether the result is valid.

### 6.6. Notes / future issues

- Decision criterion: The range that can be decided with the current specification can be distinguished from the inputs, rules, and decision examples that cannot be finalized because of unresolved matters.
- Good example: “`_UNDECIDED_`: Whether to adopt seasonal reorder points. Based on the adoption decision and the seasonal setting values, reflect them in the applicability of the inputs, the shortage decision, and the decision examples. While this is undecided, the implementation and acceptance criteria of the seasonal decision cannot be finalized”.
- Bad example: “Consider in the future”. The open question, the downstream impact, and the basis needed to decide are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                      | Reason                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bringing the steps of business processes, screen operations, physical tables, SQL, or implementation classes into the decision rules of BR                                                              | To delegate matters such as screen operations and storage methods to the deliverables responsible for each, to refer to schemas and references for physical structures, and to avoid using implementation code as a substitute for the specification |
| Copying the same rule into multiple BRs (separate the responsibilities of independent decisions, and refer to them by document ID)                                                                      | -                                                                                                                                                                                                                                                    |
| Deciding unknown default values, the order when values are missing, or whether to continue in exceptional cases by guessing. Treating unresolved matters as expected values of normal decision examples | -                                                                                                                                                                                                                                                    |
