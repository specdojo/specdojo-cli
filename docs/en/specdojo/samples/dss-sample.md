---
specdojo:
  id: specdojo:dss-sample
  type: architecture
  status: draft
  rulebook: specdojo:dss-rulebook
  part_of: []
  based_on:
    - specdojo:uis-sample
  translated_from:
    locale: ja
    source_hash: f666898c4997cb6d025e4d9021d19ff1cb638edc69cce959ffee0f999cd26736
    date: "2026-12-28"
---

# Kinuya Candy Shop Sales Management GUI Design System

## 1. Purpose and scope of application

This document defines the expression common to the sales management GUI of the shop, so that the shop representative and the family members who are shopkeeping can distinguish the importance of operations and invalid input when registering products and checking amounts. It adopts easy-to-read amounts, fixed positions of operations, and a display of states that does not rely on color, and reduces misreading and hesitation over operations during checkout.

| Item                           | Scope of application                                                                                                                                                                                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target                         | The GUI common to sales registration, product search, and checking and completing transactions. See the [[specdojo:uis-sample\|completed example of the sales registration screen]] for the business specification of sales registration                                                                                               |
| Usage environment              | A bright place in the shop, the light theme, and one shop tablet. The main conditions to check are a browser CSS viewport width of 360px or more, and a landscape display with a width of 1280px                                                                                                                                       |
| Input and checking environment | Keyboard, mouse, touch, and a barcode scanner of the keyboard input type. Screen reading is checked with the combination of NVDA and Firefox on Windows, and the versions at the time of verification are recorded                                                                                                                     |
| Out of scope                   | Receipts and the CLI. The items, operations, transitions, and business validation of each screen are covered in the UI specification (UIS); the targets of the results of use, such as the completion rate, in the usability requirements; and the error contracts and conditions for resending of the API in the cross-cutting policy |

## 2. Authoritative sources and how to apply them

In this completed example, a design tool, implementation tokens, and a component catalog have not been introduced yet, so this document is the authoritative source for the expression. When it is moved to an external authoritative source, the definitions concerned are replaced with references, and the version and key at the destination are recorded.

The Role codes in the table follow the [[specdojo:pm-roles-sample|completed example of the role list]] (ARC is the Architect, QE is the Quality Engineer, and PO is the Project Owner, who is the shop representative in this example).

| Area                            | Location of the authoritative source and reference key         | Version                     | Responsibility for updates          |
| ------------------------------- | -------------------------------------------------------------- | --------------------------- | ----------------------------------- |
| Tokens                          | The names in “Design tokens” in this document                  | Git commit of this document | ARC                                 |
| Components, states, and layouts | `dss-comp-*` / `dss-state-*` / `dss-layout-*` in this document | Git commit of this document | ARC                                 |
| Accessibility                   | `dss-a11y-*` in this document                                  | Git commit of this document | ARC (definition), QE (verification) |

With the UIS and this document as input, an agent creates a prototype and places it in `prototypes/store-gui/` in the product repository. The prototype is not maintained as a wireframe document. A confirmed difference is reflected in the UIS if it is a business specification, or in this document if it is common expression, and is then applied to the implementation. The commits of the input documents and of the prototype and implementation are left in the verification record.

## 3. Design tokens

The values are based on CSS px, and text sizes and spacing are used after conversion to relative values in which 16px is 1rem. No colors or spacing are added independently within a screen; when no use fits, a token is added as a rule change.

### 3.1. Colors

| Name                     | Value     | Use and constraints                                                                                   |
| ------------------------ | --------- | ----------------------------------------------------------------------------------------------------- |
| `color-surface`          | `#FFFFFF` | Surface of inputs, tables, and dialogs                                                                |
| `color-canvas`           | `#F3F4F6` | Screen background. The normal text placed on it is `color-text`                                       |
| `color-text`             | `#111827` | Body text, amounts, and labels                                                                        |
| `color-muted`            | `#4B5563` | Supplementary text. The background is surface or canvas                                               |
| `color-primary`          | `#1D4ED8` | Surface of primary operations, links, and focus frames                                                |
| `color-on-action`        | `#FFFFFF` | Text placed on a primary or danger surface                                                            |
| `color-danger`           | `#B91C1C` | Text and frames of errors, and the surface of destructive operations. Wording is also added to errors |
| `color-success`          | `#166534` | Text of completion notifications. The background is surface                                           |
| `color-border`           | `#6B7280` | Input frames, frames of secondary buttons, and dividers of tables                                     |
| `color-disabled-surface` | `#E5E7EB` | Surface of disabled components. The text is muted, and is not lightened with opacity                  |

Text links and frames in primary and danger are used on surface. Hovering is shown with an underline or an inner frame.

### 3.2. Text and dimensions

| Name                              | Value                               | Use and constraints                                                                                      |
| --------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `font-body`                       | `system-ui, sans-serif`             | Japanese uses the fallback font of the OS, and does not depend on the character width of a specific font |
| `text-body`                       | 16px / line height 1.5 / weight 400 | Body text, inputs, and buttons                                                                           |
| `text-caption`                    | 14px / line height 1.5 / weight 400 | Supplementary text. Not used for amounts, errors, or operation names                                     |
| `text-heading`                    | 24px / line height 1.5 / weight 700 | Screen headings                                                                                          |
| `text-amount`                     | 32px / line height 1.5 / weight 700 | Main amounts such as totals. The digits use fixed-width glyphs                                           |
| `space-1` / `space-2`             | 4px / 8px                           | Between a label and supplementary text / spacing inside a component                                      |
| `space-3` / `space-4`             | 16px / 24px                         | Spacing between groups of inputs / between sections                                                      |
| `radius-control` / `radius-panel` | 4px / 8px                           | Inputs and buttons / panels and dialogs                                                                  |
| `size-target`                     | Minimum 44px × 44px                 | Target area of buttons, inputs, and operations in rows. On enlargement, it extends to fit the content    |
| `stroke-control` / `stroke-focus` | 1px / 3px                           | Normal frame / focus frame. The focus frame is placed 2px away on the outside                            |

## 4. How to use components

The expression of states follows “Presentation of states”, and the considerations for operation and assistive technology follow “Accessibility”.

| Rule ID and component      | Selection conditions and use                                                                                                                                                                                                                    | Prohibitions and constraints                                                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dss-comp-01` Button       | Primary operations are filled with primary, secondary operations use surface and border, and destructive operations are filled with danger. The labels use the operation names in the UIS. The dimensions are size-target and radius-control    | One primary operation in one group of operations. Checkout or cancel operations with only an icon, and finalizing the checkout by an unconditional Enter, are prohibited           |
| `dss-comp-02` Input        | A permanent label, a textual indication that it is required, the unit, and the description are associated with it. Amounts are right-aligned, with “yen” displayed adjacent. The dimensions are size-target, radius-control, and stroke-control | A label that is only a placeholder, erasing a value being entered, and redefining business conditions on the component side are prohibited                                         |
| `dss-comp-03` Table        | A table with headings is used; names are left-aligned, and quantities and amounts are right-aligned. An operation in a row is given the operation name and a screen reading name for its target, and its target area is size-target             | Do not hide an operation behind a click on the whole row alone. Long product names wrap, and amounts are not truncated                                                             |
| `dss-comp-04` Dialog       | Used when the UIS calls for confirmation or search. It has a heading and a description, and distinguishes finalizing and canceling with verbs. The corner radius is radius-panel                                                                | Stacking dialogs and buttons with only “Yes” and “No” are prohibited. For a destructive operation, the initial focus is on the side that goes back without executing the operation |
| `dss-comp-05` Notification | Invalid input is shown immediately after the input field, a failure of the whole processing in the notification area directly under the heading, and completion in the same notification area                                                   | Do not remove important results and errors automatically. Do not open a dialog only for a notification                                                                             |

## 5. Layout patterns

The placement of components on each screen is checked in the prototype. The common order of information is “heading and notification → main information and input → summary and confirmation → operations”, and the visual order is aligned with the order of screen reading and Tab.

| Rule ID and pattern                         | Conditions of application                                                          | Rules for placement and changes in width                                                                                                                                                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dss-layout-01` Input and summary           | Situations in which input and checking of amounts and the like proceed in parallel | At 960px or more, two columns of main area 2 : checking area 1, with spacing of space-4. Below 960px, one column in the common order of information. The outer margin is space-3                                                                |
| `dss-layout-02` List and condition input    | Situations of searching and checking lists                                         | In the order of condition input, number of results, and table. The text of the table is not reduced; at a narrow width, only the area of the table may scroll horizontally. The area is given a name and a means of scrolling with the keyboard |
| `dss-layout-03` Confirmation and completion | Situations of showing processing results and matters to confirm                    | The content is in one column with a maximum width of 640px. text-amount is used for the main amounts. The group of operations wraps, and the DOM order is maintained                                                                            |

On enlargement too, the pattern is switched by the width conditions. The body and operations are not confined to a fixed height, and a dialog is kept within the viewport with a body that can scroll vertically. A sticky operation bar is not used, to prevent the focus and amounts from being hidden.

## 6. Presentation of states

The conditions under which a state occurs and the recovery operations follow the UIS. The following table defines the common expression conveyed to users.

| Rule ID and state        | Visual expression                                                                                | Notification, focus, and cautions                                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dss-state-01` Normal    | The tokens for colors, text, and dimensions are used, and labels are permanent                   | The focus moves by operation, and is not taken away automatically                                                                                                                                             |
| `dss-state-02` Error     | A danger frame, the text “Error”, and the cause and measure in the UIS are displayed             | On submission, the focus moves to the first invalid input. The input is associated with the description, and the input values are kept. A failure of the whole is read out only once in the notification area |
| `dss-state-03` Disabled  | disabled-surface and muted are used, and the reason for being disabled is displayed nearby       | The native disabled state is conveyed to assistive technology, and the reason is placed where it can be read even without a Tab stop                                                                          |
| `dss-state-04` Loading   | The operation label is changed to “Processing”, and the dimensions are kept                      | The processing area is notified as busy, and duplicate input of the same operation is stopped. The focus is not lost. The conditions for resending are left to the cross-cutting policy                       |
| `dss-state-05` Empty     | With a heading, the wording of the empty display in the UIS and the next operation are displayed | Communication in progress or a failure is not displayed as empty data                                                                                                                                         |
| `dss-state-06` Completed | success and the text “Completed”, and the result defined by the UIS, are displayed               | It is read out as a status notification. When it involves a transition, the focus moves to the heading of the destination                                                                                     |

## 7. Accessibility

The following numerical values are design conditions adopted in this GUI, and are not a declaration of conformance to a whole technical standard. The targets of the results of use and their evaluation conditions are managed in the usability requirements. The following table shows the rules for operation and screen reading, and the conditions for judging that they are observed.

| Rule ID       | Required rule                                                                                                                                                                                                          | Condition to check                                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dss-a11y-01` | All operations can be executed with the keyboard, and the focus can be identified by stroke-focus in primary and the gap of surface                                                                                    | Executed with Tab / Shift+Tab / Enter / Space. The focus is not cut off or hidden, and there is no unintended finalization                                                                                 |
| `dss-a11y-02` | When a dialog is opened, the focus moves inside, and Tab cycles inside it. Escape closes it as the side that goes back without executing the operation, and when it is closed, the focus returns to the starting point | When the starting point no longer exists, the focus moves to the beginning of the next group of operations. The background is excluded from what can be operated and read out                              |
| `dss-a11y-03` | A contrast of 4.5 : 1 or more is kept between normal text and the background, and 3 : 1 or more between the identifying frame of an operable component and the adjacent surface                                        | The permitted color combinations of the tokens and the focus are measured. States are also distinguished by text, frames, and the like                                                                     |
| `dss-a11y-04` | An input has associations with its label, description, and error; a table has column headings; and a notification has a role and a name                                                                                | The operation names, values, errors, and processing results are understood by screen reading. Notifications of the amount for each scan are not made continuously but combined into the most recent result |
| `dss-a11y-05` | With text enlarged to 200% and at a width of 360px, no operations, amounts, or errors are lost                                                                                                                         | There is no horizontal scrolling other than for tables, no overlapping text, and no reduction of target areas                                                                                              |
| `dss-a11y-06` | Required information is not shown by blinking or motion alone, and with the setting to reduce motion, loading is also conveyed with static text                                                                        | The content of notifications and whether operations are possible do not change with or without the OS setting to reduce motion                                                                             |

## 8. Verification, change management, and related documents

### 8.1. Verification

`nfr-usability`, `sac-usability`, `stc-store-gui`, `sysd-index`, and `sysd-cross-cutting-policy` in this example are the expected IDs of documents created where this example is used, and do not refer to the bundled kata or completed examples.

Pass or fail is judged with “Prohibitions and constraints”, “Rules for placement and changes in width”, and “Condition to check” of each rule, and with the pass/fail criteria in `stc-store-gui`. The following table maps each verification target to the corresponding needs and specifications and to how to check it, and does not restate these pass/fail criteria.

| Target                                            | Corresponding needs and specifications                               | How to check                                                                                                                                                                                                                                                 | Owner   |
| ------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| Color and text tokens, `dss-a11y-03` / `05`       | Prevention of misreading and visibility in `nfr-usability`           | Measurement of the contrast of the permitted combinations, and checking the display by width and on enlargement with long product names and amounts with the maximum number of digits                                                                        | ARC, QE |
| `dss-comp-*`, `dss-layout-*`                      | Items and operations in the UIS, and the priority of information     | Display of components and checking of the prototype with normal, minimum, and large amounts of data. Cross-checking that every operation in the UIS is assigned to one of the components or patterns                                                         | ARC, PO |
| `dss-state-*`, `dss-a11y-01` / `02` / `04` / `06` | Error recovery in the UIS, and keyboard operation in `nfr-usability` | Switching among invalid input, communication failure, disabled, empty, processing, and completed, and checking with the keyboard and screen reading                                                                                                          | QE      |
| Overall results of use                            | Completion rate, error rate, and operation time in `nfr-usability`   | User evaluation from product registration to checkout by the shop representative and the family members who are shopkeeping. The targets and conditions are looked up in the requirements, and the results are recorded in `sac-usability` / `stc-store-gui` | PO, QE  |

### 8.2. Verification stages and adoption of the baseline version

Check in the following order whether this document can be adopted as the baseline version. Only a version that meets all the done criteria of stages 1 to 3 is submitted for the adoption decision in stage 4.

| Order and stage                   | Done criteria and evidence                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Prototype check                | All operations in the UIS and the patterns in this document are mapped to the prototype, and the display results at the target widths and on enlargement and the versions of the input documents and prototype are recorded                                                                                                                              |
| 2. Rule verification              | The conformance results of the tokens, components, states, and accessibility in the preceding subsection are recorded in `stc-store-gui`, and the correction and re-check of nonconformities are finished                                                                                                                                                |
| 3. User evaluation                | The shop representative and the family user representative operate it under the conditions in the requirements, and the measurement results and their comparison with the acceptance criteria are recorded in `sac-usability`                                                                                                                            |
| 4. Adoption in the implementation | With the evidence of the preceding three stages, the unresolved matters and assumptions, and the residual risks attached, the commit of the baseline version and whether it is adopted, with the reason, are recorded in a decision in the project register where this example is used. A version that does not meet a required condition is not adopted |

When an input or record in the following table has not been created or is undetermined, the verification stops at the stage shown in the table.

| Expected input or record                  | Open questions missing when it is lacking                                                                                 | Stage at which to stop while it is undetermined              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| UIS, `nfr-usability`                      | Target operations, and usability targets and evaluation conditions                                                        | 1. Prototype check                                           |
| `stc-store-gui`                           | Procedure and pass/fail criteria of the rule verification, and where the evidence is saved                                | 2. Rule verification                                         |
| `sac-usability`                           | Acceptance criteria of the user evaluation, and where the results are saved                                               | 3. User evaluation                                           |
| `sysd-index`, `sysd-cross-cutting-policy` | Navigation links to the authoritative sources, and the responsibility boundary for communication, resending, and the like | 4. Adoption in the implementation (the processing concerned) |

An implementation for the prototype is not regarded as adoption. The results of each stage and the incomplete items are associated with the register where this example is used.

### 8.3. Changes, nonconformities, and exceptions

| Category                   | Where to copy and what to record                                                                                                                                                                                                                            | Next processing                                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Verification nonconformity | The rule ID, reproduction conditions, and test results are recorded in an issue in the project register where this example is used                                                                                                                          | After correction, it is checked again under the same conditions, and tracked in the issue until it is done                                                                                             |
| Rule change                | The target token or rule, the reason, and the affected components, screens, and verification are recorded in a todo in the same register (a change-request for a change that alters the meaning of an operation or a recovery operation and needs a review) | The impact is evaluated, and when the meaning of an operation or a recovery operation changes, the UIS is also updated. The baseline version is adopted again in the order of the preceding subsection |
| Exception decision         | The target rule, the reason, the screens to which it applies, the impact, the verification results, and the due date are recorded in a decision in the same register                                                                                        | Before adoption, whether to adopt it is decided in the ticket, and a rejected proposal is not applied                                                                                                  |

There are no exceptions at present. How to write the register follows the [[specdojo:pjr-rulebook|Project Register Rulebook]], and the ticket of an exception and the original register item refer to each other by rule ID. An exception past its due date is either returned to the original rule, or verified again and decided again in a ticket before the due date.

### 8.4. Links to related documents

`sysd-index` leads to this document and to the authoritative source of the implementation. Common implementation such as communication, authorization, and resending is the responsibility of `sysd-cross-cutting-policy`, and specifications specific to a screen are the responsibility of the [[specdojo:uis-sample|completed example of the sales registration screen]]. The table in “Verification” is the entry point to the correspondence with needs and with acceptance and testing.
