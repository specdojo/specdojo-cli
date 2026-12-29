---
specdojo:
  id: specdojo:dss-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:dss-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 970cda484c3161c11e2a9881aeb190932132082f4794a1838565ea4790423590
    date: "2026-12-28"
---

# Design System (DSS) Rulebook

This document defines the design rules that align the expression common to the GUI, and that are used for choosing components and layouts and for checking conformance.

## 1. General policy

- The subjects are tokens, components, layouts, the presentation of states, and accessibility.
- A rule in this document means a design decision that is traced by its rule ID. For each rule, show the conditions of application, what is required or prohibited, and the verification method.
- If a design tool, token definitions, or a component catalog holds the authoritative source, show its location, version, and reference key, and do not copy it. Define in this document only the range for which there is no authoritative source.
- Connect the issues of users with the reasons for adoption, so that the path can be traced from the usability targets to the rules, and to the verification of the prototype and implementation.
- **Structure of the kata**: `recipe` and `template` are `not-needed`, because the section structure, decision criteria, and completed example are all available.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification of the business.

## 2. Position in the documentation

| Kata                                                                                | What it holds                                                                                                    | Boundary with the DSS                                                                                                                 |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [[specdojo:uis-rulebook\|UI Specification (UIS)]]                                   | The purpose of use, items, operations, transitions, key points of errors, and recovery operations of each screen | The DSS does not add business operations or transitions, and defines how they are presented                                           |
| [[specdojo:nfr-usability-rulebook\|Usability Requirements]]                         | Measurable targets such as the completion rate, error rate, and operation time, and their evaluation conditions  | Targets are placed in the NFR, and the design rules that meet the targets in the DSS                                                  |
| [[specdojo:sysd-cross-cutting-policy-rulebook\|System Design Cross-Cutting Policy]] | Common rules of the implementation, such as error contracts, retries, authorization, and logs                    | The DSS covers the display of errors and the like, and does not cover the conditions for communication or business processing to hold |
| [[specdojo:sysd-index-rulebook\|System Design Index]]                               | Navigation links to the authoritative sources of the design and implementation                                   | It carries the entry points to the DSS and to the authoritative sources of the tokens and components                                  |

Do not maintain wireframes for each screen; place prototypes made from the UIS and DSS in the product repository, and verify them there. Reflect the changes you adopt in the relevant authoritative source among the UIS, the DSS, and the implementation.

## 3. File naming and IDs

- The abbreviation is `dss`, and the filename and local ID are `dss-<term>`; follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]].
- The default for common definitions referred to from multiple series is `dss-common.md` / `dss-common`. Only when the scope of application is independent, for example by group of devices, divide them as in `dss-store-gui`.
- Place a product deliverable in `docs/ja/product/040-system-design/`, and make the ID `dss-<term>`. If it is limited to a project, place it in the deliverable domain under `docs/ja/projects/<prj-id>/`, and make the ID `<project-id>:dss-<term>`. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location. When you split it into volumes, refer to the common definitions.
- Make the ID for tracing each rule individually `dss-<category>-<number>`, unique within the document (e.g. `dss-a11y-01`).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field                 | Value                                      | Required | Description                                                                                                                                                                   |
| --------------------- | ------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                | `architecture`                             | Yes      | Represents a design system                                                                                                                                                    |
| `rulebook`            | `specdojo:dss-rulebook`                    | Yes      | Declares the ID of this rulebook                                                                                                                                              |
| `based_on`            | IDs of needs and specifications            | Optional | Shows the needs and specifications that are the direct basis. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |
| `relations.satisfies` | IDs of usability requirements and the like | Optional | Used for the correspondence with usability requirements and the like                                                                                                          |

## 5. Content requirements

Place the following sections with numbers. All of them are required; for a viewpoint that is out of scope, write the reason.

| Order | Section                                                | Content                                                                                                                                                  |
| ----- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Purpose and scope of application                       | Users, issues, the target GUI, devices, and display environments, what is out of scope, and the reasons for adoption                                     |
| 2     | Authoritative sources and how to apply them            | The authoritative source, version, reference key, and responsibility for updates of each area, and how to apply them to the prototype and implementation |
| 3     | Design tokens                                          | The uses of colors, text, spacing, corner radii, and the like, their values or references to the authoritative source, and constraints on use            |
| 4     | How to use components                                  | Selection conditions, variations, combinations, and prohibited uses                                                                                      |
| 5     | Layout patterns                                        | Conditions of application, priority of information, and behavior by width and on enlargement                                                             |
| 6     | Presentation of states                                 | Expression and notification of the normal, error, disabled, loading, empty, and completed states                                                         |
| 7     | Accessibility                                          | Rules for the keyboard, focus, screen reading, identification by means other than color, and visibility                                                  |
| 8     | Verification, change management, and related documents | The correspondence between needs and rules, how to check and who checks, and where nonconformities, changes, and exceptions are copied                   |

## 6. Writing guidance

Each subsection corresponds to the section with the same name in “Content requirements”.

### 6.1. Purpose and scope of application

- Connect the issues of users with the reasons for adopting the colors, text, components, and the like.
- Put the range to check for the GUI, input means, screen width, theme, and assistive technology in a table. Distinguish physical dimensions from the CSS viewport width.
- Show what is out of scope, and refer to the UIS for business specifications specific to a screen and to the NFR for measurable targets of the results of use.

Decision criterion: The target environment and the boundary within which the rules apply can be judged.

- Good example: “Enlarge the main amounts to prevent misreading in the shop. The target is the sales GUI with the light theme and a CSS viewport width of 360px or more; receipts are out of scope.”
- Bad example: “Make it easy to use and beautiful on all devices.” (the users, environment, and reasons for adoption are unclear)

### 6.2. Authoritative sources and how to apply them

- Recommended columns: Area / Location of the authoritative source / Version and reference key / Responsibility for updates. Identify the file and library for a design tool, and the repository and relative path for code.
- For an area whose authoritative source is divided, define the order of priority.
- Show where to place the prototype made from the UIS and DSS, where to reflect it when it is adopted in the implementation, and how to record the versions of the input documents and the prototype.

Decision criterion: The definitions of the same version can be reached, and they can be applied to the prototype and implementation without maintaining the values in duplicate.

- Good example: “For colors, refer to `color.action` in `design/tokens.json` of the product repository, and leave the commit in the verification record.”
- Bad example: “Match the latest design.” (there is no location or version, so it cannot be reproduced)

### 6.3. Design tokens

- Recommended columns: Name / Use / Value and unit, or reference key / Constraints. Cover colors, text, spacing, corner radii, target areas, focus frames, and the like.
- For colors, define the permitted combinations of foreground and background; for text, the size, line height, and weight; and for dimensions, the unit and the handling on enlargement. For multiple themes, show the switching conditions.
- When no existing use fits, consider adding a token, and do not add values of your own within a screen.

Decision criterion: The token that fits the use can be chosen without guessing the value.

- Good example: “`text-caption` is only for supplementary text. Do not use it for amounts, errors, or operation names, and make its dimensions follow enlargement with relative values.”
- Bad example: “Use small text and blue.” (there is no name, unit, or constraint on use)

### 6.4. How to use components

- Recommended columns: Rule ID and component / Selection conditions and use / Prohibitions and constraints. Include buttons, inputs, tables, and dialogs, and show the reason for any that are not used.
- Show the selection conditions, variations, labels, where to refer to for dimensions, and combinations. Leave the names of business operations and whether confirmation is needed to the UIS.
- For the display of states and accessibility, refer to the common rules, and add only the conditions specific to the component.

Decision criterion: The same component is chosen for the same use, and prohibited combinations can also be identified.

- Good example: “One group of operations has one primary operation. Secondary operations have a frame, and the labels use the operation names in the UIS.”
- Bad example: “Make operations that seem important filled buttons.” (the selection conditions and priority are unclear)

### 6.5. Layout patterns

- Choose reusable patterns such as list, input, and confirmation. Recommended columns: Rule ID and pattern / Conditions of application / Rules for placement and changes in width.
- Define the priority of information, the width boundaries, the switching of columns, wrapping, scrolling, and the handling on enlargement. Do not create coordinates or placement diagrams for each screen.
- Align the visual order with the order of screen reading and Tab, and write the conditions for keeping operations available even when long text, a large amount of data, an amount with the maximum number of digits, or the like does not fit.

Decision criterion: The meaning of the information and the order of operations can be kept on both sides of a boundary and on enlargement.

- Good example: “The input and summary are in two columns at a width of 960px or more, and in one column below it. Keep the order of input, summary, and operations, and wrap the group of operations.”
- Bad example: “Place the finalize button of the sales screen at the coordinates (800, 600).” (it is specific to a screen and cannot be reused)

### 6.6. Presentation of states

- Recommended columns: State / Visual expression / Notification and focus / Cautions for operation. Include the normal, error, disabled, loading, empty, and completed states.
- Refer to the UIS for causes, measures, and next operations, and define the display position, identification by means other than color, the timing of notification, and the keeping of the focus and input values.
- Distinguish communication in progress and failure from empty, and both prevent duplicate operations and keep the focus. Leave the conditions for resending to the cross-cutting policy.

Decision criterion: Users can recognize the state and the next operation, and the change is also conveyed to assistive technology.

- Good example: “For an error, use both a frame and the text ‘Error’. On submission, move the focus to the first invalid input, and keep the values.”
- Bad example: “On failure, turn it red, and remove it after a certain time.” (it depends on color, and the information is lost before recovery)

### 6.7. Accessibility

- Keyboard operation, moving the focus in and out, the association of labels and descriptions, notification by screen reading, and identification by means other than color are required.
- Connect contrast, target areas, text enlargement, and the reduction of motion with needs or technical standards and with evaluation conditions, and distinguish design values from usability targets.
- Recommended columns: Rule ID / Required rule / Condition to check. Identify the combination of assistive technology and browser, the record of versions, the target states, and the operations to check manually.

Decision criterion: Pass or fail can be reproduced with the same environment and operations, and conformance to a whole technical standard is not declared from only some of the numerical values.

- Good example: “Tab in a dialog cycles inside it, and Escape cancels and returns to the starting point. When the starting point has disappeared, move to the next group of operations.”
- Bad example: “Give consideration to accessibility.” (there are no operations to check and no conditions for pass or fail)

### 6.8. Verification, change management, and related documents

- Recommended columns: Target rule and key of the authoritative source / Corresponding need / How to check / Owner. For the pass criteria, refer to the conditions to check of the rules in each section or to the pass/fail criteria in the test specification, and do not restate them in the verification table. Choose among static checks of tokens, display of components, operation of the prototype, and user evaluation, and check conformance to the rules separately from achievement of the usability targets.
- Show the order and end conditions of the prototype check, rule verification, user evaluation, and design adoption. For input and test documents that have not been created, write the expected ID, the open questions that are missing and their impact, and the stage at which to stop while they are undetermined.
- On a change, show the impact on tokens, components, the screens to which they apply, and verification. Copy a verification nonconformity to an issue in the register, a rule change to a todo (a change-request for a change that needs a review), and an exception to a decision; for an exception, write the target rule, the reason, the range of impact, the verification results, the due date, and the handling when it expires. Do not write the decision maker or the progress of approvals and reservations in the body; track them in the ticket.
- Place navigation links to the UIS, the usability requirements, the entry point and cross-cutting policy of the design, and acceptance and testing.

Decision criterion: It is possible to proceed to the adoption decision with evidence and unresolved matters attached, and to trace from the rules to the verification and decision records even after an update.

- Good example: “In the prototype, map all operations in the UIS to the patterns in the DSS, and correct and check again the nonconformities in the rule verification. Compare the user evaluation with the targets and conditions of the requirements, and record whether to adopt it in a decision in the register, with the evidence and the unmet conditions attached.”
- Bad example: “Adopt it once the prototype is ready.” (there is no comparison with the requirements and no verification result, so whether it was adopted cannot be traced)

## 7. Prohibited content

| Prohibited content                                                                                                 | Reason                                                                                            |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Defining the purpose, items, operations, or transitions of each screen, or business decision conditions            | The responsibilities duplicate those of the UIS                                                   |
| Maintaining wireframes for each screen as documents                                                                | Another authoritative source arises between the UIS and DSS and the prototype                     |
| Redefining the common rules of the implementation or the usability targets to achieve                              | They conflict with the cross-cutting policy and the NFR                                           |
| Copying the content of a design tool, token definitions, or a component catalog                                    | Updates of the authoritative source are not reflected, and the content is maintained in duplicate |
| Writing rules only with abstract adjectives, without showing values, selection conditions, or verification methods | The implementation and the judgment of pass or fail are not aligned                               |
