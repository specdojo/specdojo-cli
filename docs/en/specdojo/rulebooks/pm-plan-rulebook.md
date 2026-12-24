---
specdojo:
  id: specdojo:pm-plan-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:pm-plan-recipe
  sample: specdojo:pm-plan-sample
  template: specdojo:pm-plan-template
  based_on:
    - specdojo:people-and-organization-definition-standard
    - specdojo:document-metadata-standard
  translated_from:
    locale: ja
    source_hash: 64f75565ab86d3e33f66ae4b439d08ec423785c47771576fe17727bc4222803d
    date: "2026-12-23"
---

# Project Management Plan Rulebook

These rules connect the value, scope, and success criteria of the project to management, decisions, and evidence during execution. They define only the cross-cutting management policy, without restating the content of individual plans and management ledgers.

## 1. General policy

- For each management target, connect the expected value and risk, the criteria for deviation, the response, the responsibility, and the evidence.
- Take the project overview, the scope, and the success criteria as the direct basis, and make the verification of the expected value the management purpose.
- Delegate the details of individual plans and management ledgers to their authoritative sources.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

- This plan is responsible for connecting the cross-cutting management baselines and decisions, and shows where the individual plans and management records are updated.
- At a small scale, use as the basis the lightweight profile, which consists of an integrated table and decision gates, and choose the extended profile, which adds individual plans, according to contracts, audits, and the size of the organization.

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-plan.md`.
- The ID must be `<project-id>:pm-plan`, and the filename must be `pm-plan.md`.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common naming rules.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                                                                                                                                   |
| ---------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                     | Yes      | Type of the deliverable. Match it with `deliverable_type` in this document                                                                                    |
| `rulebook` | `specdojo:pm-plan-rulebook`   | Yes      | Specify the ID of this document                                                                                                                               |
| `based_on` | IDs of preceding deliverables | Yes      | Write the IDs of the overview, the scope, the success criteria, and the preceding deliverables taken as the direct basis, such as the organization definition |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the order of the headings and the skeleton of the tables and entry fields. This document defines the following requirements for the meaning.

| Requirement                            | When required                              | Decisions and basis to write                                                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Choosing the range of management       | Required                                   | The expected value, the target period, and the profile applied and the conditions for extending it                                                                                                                                                                |
| Tracing by management target           | Required                                   | Map the value and risk or condition ID to the baseline and limit, the check trigger, the response to deviation, the responsibility, and the authoritative source of the evidence                                                                                  |
| Conditions that decisions must satisfy | Required                                   | The conditions for continuing, publishing, changing, stopping, and so on, the information for the decision, who drafts it, the final decision maker, and the evidence. Includes the handling when conditions are unmet or information is insufficient             |
| Connecting updates and reports         | Required                                   | The authoritative source of each type of information, the reporting trigger, the verifier, and the revision triggers and what has to follow. Identify the responsibilities delegated to individual plans and ledgers                                              |
| Handling of undecided matters          | Required when there are unresolved matters | The open question and current state, the interim handling, and the management rows and gates that change with the decision. Refer to open questions that are in another authoritative source. If there are no unresolved matters, “None” may be stated explicitly |

- When you use the catalog, include the targets of `based_on` in the transitive closure of `depends_on`, and make putting missing dependencies in place the preceding work. Do not substitute omitting the declaration of the basis, or adding an ID outside the closure.

## 6. Writing guidance

### 6.1. Management purpose and application policy

- Decision criterion: The range and period of management are connected to the value, scope, and success criteria, and the reason for choosing how strict the management is can be explained.
- Good example: “Verify the value of SC-01 in the two weeks from the initial release. Operate in a lightweight way, and add individual plans if an external contract arises”.
- Bad example: “Manage all general PM items”. The value, the period, and the reason for choosing the range are unclear.

### 6.2. Integrated management policy

- Decision criterion: The basis, the assessment condition, the response to deviation, the responsibility, and the evidence can be traced in one line from each row. The standard columns are as follows, and columns may be combined when they can be uniquely traced from the ID that links the row. Do not settle for only a reference to a whole document.

| Column                            | Content                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------ |
| Management target                 | Unit of tracing                                                                |
| Basis                             | Document ID of the value and risk, with the relevant place or the condition ID |
| Baseline and limit                | Conditions for assessing conformance and deviation                             |
| Check trigger                     | When to observe                                                                |
| Response to deviation             | Next action                                                                    |
| Responsibility                    | Role code of the owner                                                         |
| Evidence and authoritative source | Where to record, and how the record is identified                              |

- Choose the targets that apply from the scope, the schedule, cost and burden, quality, and issues, risks, and changes. Manage cash expenditure, the work time for preparation and development, and the burden of continuing operation (daily operation and maintenance) in separate rows or with separate baselines and records, and do not regard shifting the burden as a reduction.
- For configuration management, show how the target version, the approved baselines, and the change history are identified, the verifier, and where to record. For technical management, show the trigger for detecting changes in technical constraints and external dependencies, the Role code that checks the impact and decides, and where to record. Even when these are delegated to individual policies, make it possible to trace the check and the response from the row.
- Good example: For “burden of continuing operation”, the basis is SC-03 in the success criteria document, the baseline is within the limit of that condition, the check trigger is each business day during the trial, the response when the limit is exceeded is that `PM` drafts a proposal to reduce the procedure, and the evidence is the operation time record identified by SC-03, the check date, and the verifier. The authoritative source of the numerical values and measurement procedures stays in the success criteria.
- Bad example: “Keep the participants' time within a reasonable range, and check it as needed”. The preparation time and the daily burden are mixed, and the basis, the assessment condition, and the evidence cannot be compared.

### 6.3. Decision gates and escalation

- Decision criterion: The condition IDs, the information, the final decision maker, and the record of the assessment are connected, and neither unmet conditions nor insufficient information is treated as a pass.
- Do not duplicate the success criteria and acceptance criteria; refer to the document IDs and condition IDs. Define the conditions for corrective action and reassessment, for putting on hold and stopping, and for requesting a decision on an exception, and limit exceptions to the range that the higher-level acceptance policy allows.
- Good example: “For initial acceptance, SC-01 and AC-01 to AC-04 in the success criteria are required, and if a condition is unmet or evidence is insufficient, acceptance is put on hold. After corrective action, `QE` organizes the results of the recheck, and the final decision maker of the decision gate records the result for each condition ID and the assessment”.
- Bad example: “Publish when the initial success criteria are met, and consult as needed if there is a problem”. The conditions referred to, the handling when something is insufficient, and the decision maker cannot be identified.

### 6.4. Authoritative sources, reporting, and revision

- Decision criterion: Where each type of information is updated and its verifier are uniquely clear, and the follow-up updates on a revision can be made into tasks. If an authoritative source is not yet in place, show when it will be put in place and by whom, or the reason for omitting it and the alternative place to check the responsibility.
- Connect the schedule to the authoritative source of responsibility, and do not substitute the task owner alone for the responsibility for a decision. Follow the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the conditions for adopting or omitting the RACI.
- Define the reporting triggers and verifiers for decisions, deviations, and work milestones, and refer to the respective plans for the details of quality and communication.
- When the purpose, scope, success criteria, team structure, or external conditions change, identify the affected individual plans, RACI, schedule, and evidence and the Role codes of their owners, and make the update order, due dates, and verifiers consequential update tasks.
- Good example: “When the person in charge of approval is replaced, `PM` identifies the affected places in the RACI, the member definition, and the schedule, and sets the owner and due date of the updates. `QE` checks the consistency with the final decision maker of the decision gates”.
- Bad example: “See the schedule for the owner, and revise the related documents on a change”. The authoritative source of responsibility for deliverables, what to update, and the verifier are unclear.

### 6.5. Unresolved matters

- Decision criterion: The undecided open questions and their impact are shown, and work is not started or assessed as if an undecided limit or owner had been decided. When another document is the authoritative source, refer to the open question there.
- Good example: “`_UNDECIDED_:` Limit on work time for preparing the trial. While it is undecided, the start is put on hold, and after it is decided, it is reflected in the management row for cost and burden and in the gate for the start of preparation”.
- Bad example: “Decide the limits on cost and time later”. The interim handling and what changes are unclear.

## 7. Prohibited content

| Prohibited content                                                                                    | Reason                                                                  |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Increasing management targets for the sake of coverage, without a baseline or a response to deviation | They cannot be used for decisions during execution                      |
| Treating only cash expenditure as cost, and excluding people's work and the operational burden        | A shift of the burden is overlooked                                     |
| Duplicating the success criteria in the body                                                          | The authoritative sources of the assessment conditions become scattered |
