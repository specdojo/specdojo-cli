---
specdojo:
  id: specdojo:sysd-rulebook
  type: rulebook
  deliverable_type: architecture
  status: draft
  target_format: markdown
  recipe: not-needed
  sample:
    - specdojo:sysd-head-office-product-lookup-sample
    - specdojo:sysd-head-office-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
    - specdojo:tsd-rulebook
  translated_from:
    locale: ja
    source_hash: c65484818210449a62285aa5f9ea88e5fdeb635797eaba3a6f0626875e79e600
    date: "2026-12-29"
---

# System Design Topic (SYSD) Rulebook

This rulebook defines the structure, responsibilities, constraints, and verification viewpoints of `sysd-<term>.md`. It covers individual designs used for implementation, verification, and operation decisions, and hubs that bundle child designs.

## 1. General policy

- Limit one document to one design concern. Multiple providers or methods that belong to the same common design may be split into a hub and child designs.
- Refer to the primary sources for the full text of code and settings, to `opd-*` for operation decisions, and to `opr-*` for operation steps.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification of the business.

## 2. Position in the documentation

| Document                     | Content for which it is the authoritative source                               |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `sysd-index`                 | Entry point to the whole system design                                         |
| `sysd-cross-cutting-policy`  | Required and prohibited rules that apply to multiple topics                    |
| `sysd-critical-flows`        | Up to 5 flows for preventing incidents                                         |
| `sysd-<term>` (hub)          | Common purpose and boundaries, and the conditions for selecting a child design |
| `sysd-<term>` (child design) | Detailed design of one method, provider, or function                           |

## 3. File naming and IDs

- The file name is `sysd-<term>.md`, and the ID is `sysd-<term>`. `<term>` expresses the design concern in lowercase letters, digits, and hyphens.
- Place a hub and its child designs in the same directory. Include the selection axis in the name, as in `sysd-<provider>-<topic>.md` for a split by provider.
- The index, cross-cutting policy, and critical flows are out of scope of this document.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                      | Required      | Description                                                                                                                                                                           |
| ---------- | ---------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `architecture`                                             | Yes           | Type of the design deliverable                                                                                                                                                        |
| `rulebook` | `specdojo:sysd-rulebook`                                   | Yes           | Declares the ID of this rulebook                                                                                                                                                      |
| `part_of`  | ID of the hub                                              | Child designs | Refers to the ID of the hub, and must match the list of child designs in the hub                                                                                                      |
| `based_on` | IDs of the deliverables used directly for design decisions | Optional      | Shows the IDs of the deliverables used directly for design decisions. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The section structure is optional, but make the following viewpoints traceable. The table of viewpoints and the writing guidance are enough for the decisions needed to write the document, so no recipe or template is needed.

| Viewpoint                                     | Hub                   | Child design / standalone design | Content                                                                   |
| --------------------------------------------- | --------------------- | -------------------------------- | ------------------------------------------------------------------------- |
| Purpose and scope of application              | Yes                   | Yes                              | What is in scope, what is out of scope, and the users                     |
| Design policy and rationale for adoption      | Yes                   | Yes                              | Reasons for the selection, premises, and boundaries with the alternatives |
| Division of responsibilities and boundaries   | Yes                   | Yes                              | Responsibilities of components, people, and external systems              |
| Overall structure and main flows              | Recommended           | Yes                              | Components, flow of data and control, and points of persistence           |
| Settings and interfaces                       | Navigation links only | Yes, when needed                 | Location of the SSOT, resolution rules, and compatibility                 |
| Failure, re-execution, and security           | Navigation links only | Yes, when needed                 | Failure boundaries, recovery conditions, and permission constraints       |
| List of child designs                         | Yes                   | -                                | Selection conditions, responsibilities, and references                    |
| Verification viewpoints and related documents | Yes                   | Yes                              | Navigation links to tests, operations, and the cross-cutting policy       |

## 6. Writing guidance

### 6.1. Purpose and scope of application

- Show what is in scope, what is out of scope, and the users in 1 to 3 paragraphs.
- Distinguish what is delegated to the cross-cutting policy, to the operations policy, and to the procedures.
- Separate the current state from future plans, and show the open question and the impact of undecided matters with the common labels.

### 6.2. Design policy and responsibility boundaries

- Make it possible to judge the rationale for adoption, the constraints, and what is outside the responsibility.
- Use component, responsibility, outside the responsibility, and SSOT to refer to as the columns of the table of responsibilities.
- For a cross-cutting MUST / MUST NOT, refer to the Rule ID of `sysd-cross-cutting-policy`.

### 6.3. Hubs and child designs

- Use child design ID, target, specific responsibility, and selection condition as the columns of the list of child designs.
- Place the authentication, models, settings, and limit signals specific to a provider in the child design.
- Good example: “When using Codex, see the Codex child design”. Bad example: listing the full settings of every provider in the hub.

### 6.4. Structure, flows, and settings

- Use diagrams for the main components and boundaries, and do not expand them to the level of classes and functions.
- For settings, show the meaning of the items, the resolution order, and the validation conditions.
- Move a flow whose re-executability, order, compensation, or audit matters in an incident out to `sysd-critical-flows`.

### 6.5. Verification viewpoints and related documents

- For each design constraint, choose how to check it from code, validation of settings, unit / integration tests, and review, and show the steps and the expected results.
- Lead to `sysd-index`, the cross-cutting policy, the critical flows needed, the test design, and OPD / OPR.
- If there is nothing to refer to, write `(none)` or a common label for undecided matters.

## 7. Prohibited content

| Prohibited content                                                                        | Reason                                                                      |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Restating the full settings of a child design in the hub                                  | Because the SSOT becomes scattered                                          |
| Copying a cross-cutting rule into multiple `sysd-<term>` documents                        | Because they become inconsistent when the rule changes                      |
| Writing operation commands as long procedures                                             | Because it encroaches on the responsibility of OPR                          |
| Omitting the viewpoints of failure, re-execution, permissions, or verification            | Because the information for deciding on implementation and tests is missing |
| Bundling designs that have no parent-child relationship into the same hub for convenience | Because the selection axis and the responsibility boundary become unclear   |
