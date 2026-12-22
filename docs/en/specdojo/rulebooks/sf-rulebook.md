---
specdojo:
  id: specdojo:sf-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:sf-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: 09d53cda57e7872c32d1e923248e14e9b916e98a1a16b83f416d7e3033265434
    date: "2026-12-23"
---

# System Function Specification Rulebook

A system function specification (SF) allocates business requirements to an individual system function, and defines the purpose, inputs and outputs, behavior, and constraints needed for design, implementation, and acceptance decisions. Schemas, references, and guides are the authoritative sources for values, syntax, and data structures.

## 1. General policy

- Cover one function in one deliverable. Determine its responsibility from the users' business problem, the expected value, the scope, and what is out of scope, and map the main requirements to the higher-level purpose and the specifications they are based on.
- Connect the requirements of the business process specification (BPS) and of the points of contact with users to inputs, processing, outputs, exceptions, and acceptance criteria. Functions without a screen, such as a CLI or automatic execution, are also covered.
- Describe the results that the system guarantees and the responsibility boundaries. Do not duplicate operating procedures, the internal implementation, field definitions of schemas, or lists of setting values.
- The higher-level `sf-index` is the authoritative source for the list of all functions and the common policy. In an individual function, describe the differences and the mapping.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

- Apply the [[specdojo:sf-index-rulebook|System Functions Index Rulebook]] to the index hub. This document covers the individual functions that detail the rows of the index.
- From the upstream BPS, business rules (BR), and business event specifications (BES), identify the references for the business steps and decisions that the function is responsible for, and map the points of contact to the UI specification (UIS), the CLI specification (CLIS), and the external interface specification (IFX).
- Downstream component design, data design, test specifications, and operations procedures take this specification as input. Handle the impact of changes in “Unresolved matters and impact of changes”.

## 3. File naming and IDs

- Use `sf-<term>.md` for the file name and `sf-<term>` for the deliverable ID. Make `<term>` a slug of lowercase letters, digits, and hyphens that represents the business responsibility of the function, and make it unique within the Unit (e.g. `sf-task-execution`).
- `sf-index.md` and the ID `sf-index` are reserved for the index hub. Do not add a project ID, an authority, an implementation class name, or a temporary sequence number to the ID of an individual function.
- Follow the deliverable catalog for the location, and the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for naming and management boundaries. When splitting or merging, also check the mapping between the index and the documents that refer to the function.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                       | Required | Description                                                           |
| ---------- | --------------------------- | -------- | --------------------------------------------------------------------- |
| `type`     | `requirement`               | Yes      | Represents an individual function                                     |
| `rulebook` | `specdojo:sf-rulebook`      | Yes      | Declares the ID of this rulebook                                      |
| `part_of`  | Index or parent deliverable | Optional | Use it when there is an index or parent deliverable it belongs to     |
| `based_on` | Direct basis                | Optional | Compare it with the preceding dependencies in the deliverable catalog |

## 5. Content requirements

Start with the following sections, and add subsections for each process or integration as needed.

| No. | Section title                                   | Required    | Purpose and requirements                                                                                                                                                                                                                                                        |
| --- | ----------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Purpose and overview                            | Yes         | Defines how the business problem and expected value relate to the higher-level purpose, the scope and what is out of scope, and the users, readers, and usage situations                                                                                                        |
| 2   | Mapping to business processes and screens       | Yes         | Maps the processing steps of the BPS to the responsibilities of the function, and maps the applicable points of contact, such as UIS, CLIS, IFX, and BES, to what is handed over. When there is no point of contact, also gives the reason                                      |
| 3   | Inputs, outputs, and premises                   | Yes         | Defines the logical information of the inputs and outputs, where it comes from and goes to, the conditions under which it is required, the authoritative source of the contract, the start conditions, and the postconditions of normal and abnormal ends                       |
| 4   | Processing requirements and functional behavior | Yes         | Defines the start conditions, the processing responsibilities, the results to finalize, the references to BR and status definitions (STSD), and the conditions for notification, retention, and recovery on exceptions                                                          |
| 5   | Non-functional and technical constraints        | Yes         | Shows the applicable constraints on performance, availability, permissions, confidentiality, external dependencies, and compatibility, with their scope of application. Identifies the authoritative sources of values, structures, and versions, and separates undecided items |
| 6   | Operating procedure and command references      | Yes         | Shows the references for operation, settings, and failure recovery, and the purpose of each reference. Identifies where operational inquiries and escalations go, by role and reference document                                                                                |
| 7   | Verification and acceptance viewpoints          | Yes         | Shows the requirements with their corresponding normal, abnormal, and boundary conditions, the observable expected results, the verification methods, and the roles that check, so that a third party can judge pass or fail                                                    |
| 8   | Unresolved matters                              | Conditional | When there are unresolved matters, assumptions, or matters to investigate, shows the open questions and their impact. Includes the interim handling, and the requirements and acceptance criteria to correct after the decision                                                 |

## 6. Writing guidance

This section shows the decision criteria and the good and bad examples for each section.

### 6.1. Purpose and overview

- State “which problem of whom is improved by which outcome” together with the higher-level purpose and needs, and map the check of success to “Verification and acceptance viewpoints”.
- State the scope and what is out of scope as a pair, and state explicitly the boundaries at which work is handed over to other functions or to human decisions. Distinguish the users of the function from the readers who use the document for design and verification.
- Good example: “The person in charge of execution can check the reason for the stop and the saved deliverables, and decide whether to resume. The function is responsible up to recording the execution result, and hands over to the business decision on completion.”
- Bad example: “A function that launches an agent.” With only the means, launching, neither the problem to solve nor the responsibility boundary can be judged.

### 6.2. Mapping to business processes and screens

- Map the processing steps of the BPS to the inputs, outputs, and processing requirements of this function. For a function without a screen, show the point of contact that starts it, such as a CLI or an event.
- If the upstream specification has not been created, show the basis that has been checked, such as the catalog, and the provisional range. Do not invent IDs of detailed steps; leave the mappings that have not been compared, and their impact, in “Unresolved matters”.
- Use “Source specification and step”, “Responsibility of this function”, and “Corresponding requirements, inputs, and outputs” as the basic columns of the mapping table, and for integrations add “Point of contact”, “Trigger and handover”, and “Responsibility boundary”.
- Good example: “Receives the result at the verification step, records the failure, and stops the integration. For the contract of the verification command, see the corresponding reference.”
- Bad example: “Corresponds to the BPS.” It is unclear what the function takes on in which step.

### 6.3. Inputs, outputs, and premises

- Show data by logical business names, and identify the authoritative sources, such as BDD, CDT, BES, IFX, and schemas. Do not write lists of implementation variables or internal structures.
- Distinguish the premises, the results finalized at a normal end, and the information that is kept or not changed at a failure. When the conditions differ by path or execution method, add the scope to which each applies.
- Good example: “For an execution whose status is tracked, the completed status is recorded. For a one-off execution that is not tracked, the status is not changed.”
- Bad example: “Always complete the task on success.” It extends the postcondition even to paths that are not tracked.

Recommended columns of the input and output table, with a fragment of an entry:

| Category | Information                                | From / to                            | Requirement level and finalization conditions | Authoritative specification                            | Corresponding requirement |
| -------- | ------------------------------------------ | ------------------------------------ | --------------------------------------------- | ------------------------------------------------------ | ------------------------- |
| Input    | Saved deliverables and reason for the stop | Execution record / resume processing | Required when resuming                        | Specify the document and schema of the record contract | Premises for resuming     |

### 6.4. Processing requirements and functional behavior

- Put the start conditions, processing responsibilities, and observed results together, and attach a heading or requirement ID to each unit that can be assigned to design and tests.
- Refer to BR for business decisions and to STSD for statuses and transitions, and write how the function uses the result of the decision. Distinguish success of the processing, completion of the work, and human acceptance approval.
- Organize abnormal cases by “Condition”, “Notification and information kept”, and “Condition for recovery or resumption”, and do not treat the failure of an external service as success.
- Good example: “When verification fails, keep the failure result, and do not integrate deliverables that have not been verified. Make successful re-verification after correction the condition for integration.”
- Bad example: “Recover appropriately if there is a problem.” It has no stopping position, information to keep, or recovery condition.

### 6.5. Non-functional and technical constraints

- Show the target of each constraint, the paths to which it applies, its basis, and how it is assessed. Leave values such as performance, concurrency, and timeouts to the authoritative sources of settings and contracts, and make it possible to assess the cases of an override, an omission, and non-applicability as well.
- Show the responsibilities of both sides of an integration, the handling of failures, and the requirements for permissions and confidentiality. For public data contracts, identify the authoritative sources of the logical contract, the schema, and version management, and where to check compatibility, and do not assert undefined compatibility behavior.
- Distinguish the current behavior from the change being required, and show the downstream impact of constraints that differ from the existing behavior. Do not write an undecided value as a default value.
- Good example: “On paths to which the limit applies, record the reason for the stop when the effective setting value is exceeded. Assess the case where the limit is omitted, and the paths that are out of scope, by the contract in the configuration guide.”
- Bad example: “The limit is 1 on all paths.” It is a fixed value that shows neither the authoritative source, the target, nor the differences by setting.

### 6.6. Operating procedure and command references

- Guide readers to the documents for getting started, settings, and failure recovery with the columns “Reference”, “Type”, and “Purpose of reference”. If there is no operation, give the reason and where to check.
- Define who gives the first response to a failure, and under which condition it is handed over to which role. Leave the details of procedures and contacts to the operations procedures and the organization definition.
- Good example: “The person in charge of execution checks the decision on resuming in the operation guide. If a change to a contract or protected setting is needed, it is handed over to the PM and ARC.”
- Bad example: “Contact the person in charge if you are in trouble.” Neither the responsible role nor the navigation link to the reference can be identified.

### 6.7. Verification and acceptance viewpoints

- Map normal cases, inputs that are not valid, external failures, and boundary conditions to each main requirement, and give the reason for any that do not apply. Tie the success criteria to the outcomes for users and to the protection provided on failure.
- Use “Viewpoint ID”, “Target requirement”, “Target condition”, “Expected result to observe”, “Verification method and evidence”, and “Role that checks” as the basic columns of the table, and express the conditions and results so that pass or fail can be judged.
- For constraint values, use the effective values of the authoritative source, and distinguish the conditions of an override, an omission, and non-applicability. When measurement or a check on actual devices is needed, show the method and the person in charge, and do not treat what has not been done as passed.
- Good example: “QE confirms in the execution record that, when verification fails, the failure output remains in the evidence, and neither an integration record nor a completion record is created.”
- Bad example: “Works correctly in both normal and abnormal cases.” It has neither the information to observe nor the boundary between pass and fail.

### 6.8. Unresolved matters and impact of changes

- For undecided mappings, contracts, and acceptance values, show the open questions and their impact (the interim handling, and the requirements and acceptance criteria to correct after the decision).
- From a change to an input, output, status, point of contact, constraint, or acceptance criterion, identify the impact on the upstream specifications, the UI, database, and component design, the schemas, generation processing, and commands, the tests, and the operations procedures. Also show the compatibility, whether dependent work may start, and the conditions for rechecking.
- Good example: “The BPS has not been created, so the mapping of the steps and the design boundary are provisional. After they are decided, compare ‘Mapping to business processes and screens’ with the inputs, outputs, and processing requirements, and until then do not use the parts that have not been compared as finalized design input.”
- Bad example: “Decide the details later.” It has no undecided range, impact, or interim handling.

### 6.9. Judging completion and approval

- The conditions for completion are that the required sections are concrete, that the document is consistent with the upstream specifications and contracts, that the main requirements correspond to the acceptance criteria, and that the `done_criteria` of the catalog have been checked. Treat a condition that depends on an upstream specification not yet created, or on a contract that does not match, as unmet.
- Execute, compare, and measure under the conditions of “Verification and acceptance viewpoints”, and compare the expected results with the evidence. Do not pass a range whose acceptance values are undecided or whose check has not been done, and distinguish it from the range already assessed.
- Good example: “In the resume test, the saved deliverables were carried over. The resource constraint is not assessed because its acceptance value is undecided, and the results are kept separate.”
- Bad example: “The normal case worked, so accept the whole function.” The exceptions, boundary conditions, and unmet conditions have not been checked.

## 7. Prohibited content

| Prohibited content                                                                                                                                  | Reason                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Confusing the responsibilities of the index hub and of individual functions, and ending an individual specification with only a function list table | The `sf-index` rulebook applies to the index hub, and this document covers the individual functions that detail the rows of the index |
| Restating command syntax, lists of arguments and options, interactive procedures, or screen operating procedures                                    | Schemas, references, and guides are the authoritative sources for values, syntax, and data structures                                 |
| Copying lists of schema fields, implementation classes, methods, and internal structures, SQL, or physical table definitions                        | Schemas, references, and guides are the authoritative sources for values, syntax, and data structures                                 |
| Duplicating all steps of the BPS, the decision logic of the BR, or the layout of the UIS                                                            | This document identifies references from the upstream BPS and BR and from the points of contact with users                            |
| Treating references that have not been created, or values and compatibility policies that have not been agreed on, as decided                       | Undecided mappings, contracts, and acceptance values are handled by showing the open questions and their impact                       |
| Placing postconditions without a scope of application, or pass or fail criteria that say only “appropriately” or “correctly”                        | The verification and acceptance viewpoints must allow a third party to judge pass or fail                                             |
