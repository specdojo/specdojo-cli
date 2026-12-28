---
specdojo:
  id: specdojo:pm-raci-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:pm-raci-recipe
  sample: specdojo:pm-raci-sample
  template: specdojo:pm-raci-template
  based_on:
    - specdojo:people-and-organization-definition-standard
  translated_from:
    locale: ja
    source_hash: 469cc7ecbd4894b376772d8a70bc6fe456d4e96bafbb0d84ab5b1d7f098d2974
    date: "2026-12-28"
---

# RACI Rulebook

These criteria show the responsibility boundaries of deliverables and decisions, and prevent conflicts of responsibility and stalled decisions.

## 1. General policy

- Handle the responsibility boundaries of medium-scale projects and above. For the conditions under which the RACI may be omitted in a small-scale project, follow “Responsibilities by file” in the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]].
- Do not list all deliverables. Choose targets in which responsibilities can conflict, such as main deliverables, value, changes, quality exceptions, and publication.
- The coverage condition is that the responsibility for the work, the final decision, and the necessary parties to consult can be checked for business, technology, and quality. For a viewpoint that does not apply, show the reason for omitting it, and do not add rows or unadopted roles only for the sake of checking.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance criteria of the business.

## 2. Position in the documentation and term definitions

Follow the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for symbols and terms.

The organization definition is the authoritative source for the adopted roles, and the role definition for the role codes and responsibilities. The RACI manages the assignment of responsibilities, and the schedule manages the `owner` of individual tasks.

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-raci.md`.
- The ID must be `<project-id>:pm-raci`, and the filename must be `pm-raci.md`.
- Identify each row by a deliverable ID or by the name of a decision or process, and make sure that a merged row can also be uniquely matched from each deliverable.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                                                                           |
| ---------- | ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `rulebook` | `specdojo:pm-raci-rulebook`   | Yes      | Specify the ID of this document                                                                       |
| `based_on` | IDs of preceding deliverables | Optional | When used, specify the actual basis included in the dependencies, such as the organization definition |

## 5. Content requirements

The declared template is the authoritative source for the skeleton, and the sample for the completed example. The following are required.

- Range in which responsibilities are checked: the scope, the omitted range and the reason, the reference to the adopted roles, and the handling of holding multiple roles and of agent support.
- Assignment of responsibilities: two tables, one by deliverable and one by decision and process. Each row has exactly one `A` and one or more `R`. One role may hold both as `A/R`. Write `C` / `I` when needed.
- Comparison of owners: identification of the main owner, references to the schedule and to the authoritative sources of the assignments, and what to update on a mismatch.
- Continuity of responsibilities: the triggers for revision and what is checked.

## 6. Writing guidance

### 6.1. Application policy

- Decision criterion: From the initial scope and the organization definition, check the rows that handle agreement on the business, realization and change of the technology, and verification and assessment of quality. Use the necessary adopted role codes as columns, and show the reason for each column you omit.
- `_ROLE_CODE_` in the template is an example to be replaced with the adopted roles and increased or decreased in number; it is not a fixed required column.
- Good example: Limit the scope, as in “Covers the initial release, and handles business agreement, implementation, and quality assessment. The next expansion is out of scope”, and refer to the organization definition.
- Bad example: Write only “Covers all work”, and use columns that include unadopted roles as they are.

### 6.2. RACI by deliverable

- Decision criterion: Group the main deliverables, management plans, and what is published into units with the same responsibilities. Separate deliverables whose main owner or `A` differs, and do not make an independent row for a generated view with the same responsibilities as its authoritative source.
- Leave a cell without consulting or sharing involvement blank or write `—`, and be consistent within the table.
- Good example: Group management documents with the same assignment of responsibilities by target ID, and use a separate row for design documents led by the technical owner.
- Bad example: Copy the entire catalog, or put even strategy documents with a different owner together under the `R` of the management owner.

### 6.3. RACI by decision and process

- Decision criterion: Separate targets whose final decision maker differs, such as value for the parties concerned, cost and burden, changes, quality exceptions, and publication. When a row overlaps a deliverable row, state explicitly the range that each `A` decides, and make the verifiers and parties to consult on business, technology, and quality traceable from the adopted roles.
- Good example: Distinguish that the `A` of “Operation of the creation flow” decides on order and progress, and that the `A` of each deliverable row approves the content.
- Bad example: The table can be read as if the `A` of “Creation of deliverables” also approves the content of each deliverable, or quality exceptions and publication decisions are grouped without checking who is responsible.

### 6.4. Mapping to the schedule and executing parties

- The main owner is the one `R` (including `A/R`) that leads the target work. In a row with more than one `R`, note the role code of the main owner and the range of responsibility for each piece of work.
- Use as the main owner the `R` closest to the action of the task. If it cannot be uniquely determined, check the responsibility boundary and split the task.
- Follow “Expanding owners into the schedule” in the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for comparing owners. Check the explicit `owner` in the WBS first, and distinguish creation work from separate tasks and milestones for approval, review, and external waiting, for which `A` / `C` is allowed.
- Refer by document ID to the authoritative sources of the WBS and schedule (the strategy and settings when they are generated) and to those of the assignments. From the cause of a mismatch, state explicitly which to correct: the assignment of responsibilities in the RACI or the authoritative source of the task definition.
- Good example: In a row with more than one `R`, note “The business owner organizes the requirements, and the technical owner designs the configuration” with the adopted role codes, and compare the approval task with the corresponding `A`.
- Bad example: Do not note the main owner among several `R`s, and choose one afterward because it is the `owner` currently in the schedule.

### 6.5. Revision triggers

- Decision criterion: From changes in the scope; the adopted roles; the merging, splitting, or retirement of main deliverables; decision gates; the owners in the schedule; and whether holding multiple roles can continue, identify the affected rows, references, and owners. Check consistency with the organization, role, and member definitions, the WBS and schedule, and the communication plan.
- Good example: When quality assessment is backed up, show the responsibility boundary where the decision is pending, the affected tasks, and the interim handling, and revise the parties to consult and the escalation.
- Bad example: Write only “Revise when needed”, or accumulate the decision history or the status of issues in the rows of the RACI.

## 7. Prohibited content

| Prohibited content                                                                     | Reason                                                                                              |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Mechanically listing the entire deliverable catalog or generated views                 | Maintenance increases, and the main responsibilities get buried                                     |
| Allowing a missing `A`, more than one `A`, or a missing `R`                            | The final responsibility or the responsibility for the work becomes unclear                         |
| Leaving the ranges of responsibility and the main owner of several `R`s unidentifiable | The owners of individual tasks cannot be compared                                                   |
| Changing an `owner` in disregard of the priority order of the WBS or the task type     | The correspondence between the higher-level standard and the assignment of responsibilities is lost |
| Merging responsibility boundaries because one person holds multiple roles              | The distinction between decisions and work is lost                                                  |
