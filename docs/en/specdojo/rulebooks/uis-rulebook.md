---
specdojo:
  id: specdojo:uis-rulebook
  type: rulebook
  deliverable_type: ui
  status: draft
  target_format: markdown
  sample: specdojo:uis-sample
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 5bfb60e678f923f897082b416e24d512f6342a392e689929e2af905ee0e4fa7a
    date: "2026-12-28"
---

# UI Specification (UIS) Rulebook

These rules are for describing in a unified format the purposes that business users achieve through a GUI screen, the information displayed, the operations, the transitions, the input constraints, and the recovery from errors.

## 1. General policy

- Cover GUIs such as web, tablet, and desktop screens and the input fields of editor extensions, and define one screen in one file. Include accompanying confirmation dialogs in the operations and transitions of that screen. For a CLI, follow the [[specdojo:clis-rulebook|CLI Specification (CLIS) Rulebook]].
- Describe the conditions and results that users can observe. In addition to the normal path, cover the states that occur on the target screen, such as an empty list, processing in progress, invalid input, insufficient permission, and communication failure.
- Define the meaning of the display items and the business effect of the operations. Define the colors, typography, components, layout patterns, and accessibility that span screens in the [[specdojo:dss-rulebook|Design System (DSS)]], and do not maintain wireframes of each screen as documents.
- Write the same decision in one place. “Validation” is the authoritative source for the input conditions, and “Error display and the user's next action” for the display and recovery at a failure; the other sections refer to them by section title.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables.
- **What to update at a revision**: When you change display items, operations, transitions, input conditions, or recovery, or retire a screen, check the screen index it belongs to, the transitions and handed-over information of other screens that lead into or out of it, and the corresponding acceptance criteria and implementation. UX updates the UI specifications and the screen index, QE the acceptance criteria, and DEV the implementation accordingly.

## 2. Position in the documentation

- It belongs to `user-interface-model` in the business specifications, and works out business process specifications (`bps`) and system functions (`sf`) into interactions with users. Refer to the higher-level specifications as the authoritative sources for common business rules and terms.
- Handle the design of internal APIs, storage methods, and UI components in the subsequent system design. In the UI specification, describe only up to what users can confirm, such as whether saving succeeded and the conditions for a retry.

## 3. File naming and IDs

- The file name is `uis-<term>.md`, where `<term>` is a lowercase kebab-case name that expresses the screen (example: `uis-sales-register.md`).
- Use `uis-<term>` for the document ID of a product document and `<project-id>:uis-<term>` for that of a project document, and make it match the declaration in the deliverable catalog. The bundled completed example is `specdojo:uis-sample`.
- The file name `uis-index.md` and the ID `uis-index` (`<project-id>:uis-index` for a project document) are reserved for the index of the screens; do not use them for an individual screen.
- Write the screen name in the H1. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common principles of naming.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                  | Required | Description                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `ui`                                                                   | Yes      | Represents a UI specification                                                                                                                                                                                                     |
| `rulebook` | `specdojo:uis-rulebook`                                                | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                  |
| `part_of`  | The screen index it belongs to (`uis-index`)                           | Optional | If there is no relationship, use an empty array, and do not write the ID of a document that has not been created                                                                                                                  |
| `based_on` | IDs of the existing business processes and functions used as the basis | Optional | If there is no relationship, use an empty array, and do not write the ID of a document that has not been created. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

```yaml
---
specdojo:
  id: uis-sales-register
  type: ui
  status: draft
  rulebook: specdojo:uis-rulebook
  part_of: []
  based_on: []
---
```

## 5. Content requirements

Arrange the sections in the following order. When an optional section is omitted, close up the numbers.

| Section                                  | Required / optional                        | Purpose and writing requirements                                                                                                                                                                                                |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                 | Required                                   | Shows in 1 to 2 sentences the target business operations and the result achieved with the screen. The usage environment and the scope may be added                                                                              |
| Target users / purpose of use            | Required                                   | Shows the business roles that operate the screen, and the business purpose that each role achieves. If permissions differ, shows the range of operations                                                                        |
| Display items                            | Required                                   | Shows matters such as the item name, the type, the meaning of what is displayed, whether it can be edited, the initial value, the display when the value has not been obtained, and the trigger for updates                     |
| Operations                               | Required                                   | Shows the operation name, the target, the preconditions, and the result. Includes when an update is finalized, and the conditions for re-execution during processing and after a failure                                        |
| Transitions                              | Required                                   | Shows the trigger, the source, the destination, the condition, and the information handed over. Also shows whether the input is kept / discarded when going back or canceling. If there is no movement between screens, says so |
| Validation                               | Optional, but required when there is input | Shows the target, the requirement level, the format, range, and correlation, when it is judged, and the corresponding error                                                                                                     |
| Error display and the user's next action | Required                                   | Shows the conditions for occurrence, the key points of the display, the states that are kept / updated, and the user's recovery operation and its result                                                                        |
| Notes / future issues                    | Optional                                   | Shows the extensions that are not included in the current scope, and the open questions and impact of unresolved matters                                                                                                        |

Map related operations, transitions, input constraints, and errors to one another with the same names. Refer to existing needs, business rules, and acceptance criteria, and do not restate their full text.

## 6. Writing guidance

The columns of the tables are the recommended format, and another format that satisfies the content requirements may also be used.

### 6.1. Overview

- **Decision criterion**: It is clear in which situation of which business the screen is used, and who completes what with it. Leave the full lists of display items and operations to their own sections.
- **Good example**: “A screen on which the shop staff, in the shop, register the products purchased and the amount received, finalize the sale, and check the change.”
- **Bad example**: “A screen that makes sales convenient.” (the users and the business to complete are unclear)

### 6.2. Target users / purpose of use

- **Decision criterion**: For each role, the usage situation corresponds to the result achieved, and if permissions differ, the range of operations allowed is clear. Distinguish whether the customer operates the screen directly or receives the result through the shop staff.
- **Good example**: “The shop staff and the shop representative check the purchase line items and the change while serving customers. Both roles are allowed to register sales. The person in charge tells the visitor the total amount.”
- **Bad example**: “Users use the system.” (the business roles and the purpose of use are not determined)

### 6.3. Display items

- **Decision criterion**: The business information displayed and the meaning of its values, including empty, not obtained, and processing in progress, can be read. Write the unit for amounts of money and quantities. For calculated values, write the meaning of the calculation or refer to the higher-level rule, and place the allowed range of input in “Validation”.
- **Good example**: “Total amount due / aggregation / total of the line item subtotals, in yen / not editable / 0 yen when there is no line item. Recalculated when an addition, a quantity change, or a deletion succeeds”
- **Bad example**: “Display the total field in red at the lower right.” (the meaning of the value and the condition for updating it are not determined)

### 6.4. Operations

- **Decision criterion**: Whether the operation can be executed, and the business state after success, cancellation, and failure, can be judged. For an operation that involves saving or finalizing, write what happens when it is operated again during processing, how to confirm the result when it is unknown, and the conditions under which it can be retried.
- **Good example**: “Finalize the checkout / a transaction being registered that has line items and satisfies the input constraints / operating it again is disabled during processing. On success, the sale and inventory are finalized and the screen moves to the completion screen. When the result is unknown, follow ‘Error display and the user's next action’”
- **Bad example**: “Pressing the finalize button saves it.” (the conditions for saving and the handling of a double operation are unclear)

### 6.5. Transitions

- **Decision criterion**: The ways in, out, and back can be traced from the trigger and the business condition. When a dialog is involved, show both confirming and canceling, and write “None” if there is no information to pass. For a destination that has not been created, write the screen name and ID in backquotes.
- **Good example**: “Return from the product selection / ‘Select’ / `Product search screen` / `Sales registration screen` / a product has been selected / product code. The existing line items are kept”
- **Bad example**: “Selecting proceeds to the next screen.” (the destination and the information handed over are not determined)

### 6.6. Validation

- **Decision criterion**: The same input always gives the same pass-or-fail decision, and it can be verified with boundary values. If the conditions differ between input and finalization, distinguish them, and for a violation show the name of the corresponding error in “Error display and the user's next action”. Place the state that is kept in the section on errors.
- **Good example**: “Quantity / required / an integer from 1 to 999 / at a quantity change and at the finalization of the checkout / Invalid quantity format or range”
- **Bad example**: “The quantity is appropriate.” (neither the allowed range nor when it is checked can be judged)

### 6.7. Error display and the user's next action

- **Decision criterion**: The user can judge the current state, whether it has been finalized, and the operation that can be executed next. Do not use an internal exception name as a substitute for the key points of the display. When recovery needs another screen or an operator, show where to go and the information to pass.
- **Good example**: “Checkout result unknown / a response cannot be received after the finalization request / ‘Please check the checkout result’ and the transaction number / the line items and the amount received are kept, and editing and finalizing the checkout are disabled / query the same transaction with ‘Check result’”
- **Bad example**: “Communication error. Finalize again.” (a transaction that has already been finalized may be registered again)

### 6.8. Notes / future issues

- **Decision criterion**: The current behavior can be distinguished from future extensions. For an unresolved matter, add a marker such as `_UNDECIDED_` and write the open question and the impact, and do not create columns for the category, owner, or decision timing of a management ledger (tracking is done in the register). Do not place a decision needed for the current behavior only in this section.
- **Good example**: “Electronic payment is a future extension, and the payment methods and the cancellation procedure are decided at its introduction.”
- **Bad example**: “How to handle errors will be considered later.” (the conditions for implementing and verifying the current screen are missing)

## 7. Prohibited content

| Prohibited content                                                                                                            | Reason                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Defining a group of CLI commands as a screen or screen transitions                                                            | Because clis is responsible for the requirements specific to a CLI                      |
| Specifying wireframes, layout drawings, pixel coordinates, CSS, or colors, fonts, and component placement                     | Because it exceeds the range of decisions of the business specifications                |
| Specifying physical tables, physical columns, SQL, implementation classes and functions, or UI libraries                      | Because it couples the document to the choices of the subsequent design                 |
| Explaining an operation only by listing clicks and key inputs word for word                                                   | Because the preconditions and the business effect of the operation cannot be judged     |
| A list of errors without recovery operations, or instructions to re-execute unconditionally an update whose result is unknown | Because the conditions under which the user can safely resume the business are missing  |
| Rephrasing the input conditions or the recovery steps outside the section that is their authoritative source                  | Because the same decision is written in several places, and they disagree at a revision |
| Restating the full text of common business rules or higher-level specifications                                               | Because it leads to inconsistency with the authoritative source and missed updates      |
