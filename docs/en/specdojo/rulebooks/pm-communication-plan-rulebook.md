---
specdojo:
  id: specdojo:pm-communication-plan-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:pm-communication-plan-recipe
  sample: specdojo:pm-communication-plan-sample
  template: specdojo:pm-communication-plan-template
  based_on:
    - specdojo:people-and-organization-definition-standard
  translated_from:
    locale: ja
    source_hash: a97a65a743cc3ef3751d791b7341e135f81c283b577252282b41c8606ed779d9
    date: "2026-12-28"
---

# Communication Plan Rulebook

These criteria define the communication occasions for decisions, checks, and sharing, and their evidence.

## 1. General policy

- Prevent important decisions, checks with the parties concerned, agreements on cost and burden, and publication decisions from failing to be communicated.
- Combine meetings, reports, and notifications into one table. Do not make regular meetings required; asynchronous checks may be chosen.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

This plan turns the decision gates in the management plan and the information needs in the stakeholder register into specific reports, contact, and meetings. It is a document for deciding whom to inform, when, by which decision path, and where to record, at work milestones and when a problem occurs. The register is authoritative for the expectations, concerns, and influence of stakeholders, and the role definition for the Role codes.

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-communication-plan.md`.
- The ID must be `<project-id>:pm-communication-plan`.
- In every section of the body, write stakeholders by stakeholder ID, and responsible parties (including those who copy or update records) by adopted Role code.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                     | Required | Description                                                                                                                                                                                 |
| ---------- | ----------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                                 | Yes      | Document type                                                                                                                                                                               |
| `rulebook` | `specdojo:pm-communication-plan-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                            |
| `based_on` | IDs of preceding deliverables             | Optional | The direct basis, such as the management plan and the stakeholder register. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

| Section                                  | Required | Content and acceptance criteria                                                                                                                   |
| ---------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Policy and scope of application          | Yes      | The target and purpose, the choice between synchronous and asynchronous, and the boundary of decisions between humans and AI Agents are clear     |
| Communication occasions                  | Yes      | Each row corresponds to an information need in the register, and the target, the responsibility, and where the evidence is recorded are filled in |
| Escalation                               | Yes      | The decision path for each condition can be traced                                                                                                |
| Information management and publication   | Yes      | The range of sharing and where to record for each information category, and who copies verbal decisions, are clear                                |
| Revision triggers and unresolved matters | Optional | The revision triggers and what has to be updated, and the impact, decision timing, and decision maker of the open questions                       |

## 6. Writing guidance

### 6.1. Policy and scope of application

Summarize the target project, the types of agreement needed, and whether there is a standing meeting or an asynchronous check at work milestones. State explicitly that an AI Agent is limited to supporting the organizing of records and drafting, and that a human Role code takes on the decisions of agreement, approval, and publication.

- Good example: “Asynchronous checks with Issues and Pull Requests are the basis, and face-to-face contact is limited to preparing for the trial and interviews. An AI Agent makes drafts, and `PO` decides on approval and publication”
- Bad example: “Cooperate closely with stakeholders” (neither whether it is synchronous or asynchronous nor the boundary for AI Agents can be read)

### 6.2. Communication occasions

Convert the information needs in the register into occasions for decisions, checks, sharing, and consultation, and write the target, the responsibility, and, as the evidence, where the result is recorded. Do not place a row that corresponds to no information need, or a row without a place to record.

- Good example: “Ask `STH-SHOP-OWNER` in an Issue to decide on a change of scope. The responsibility is `PM`, and the evidence is the ID of the `change-request` item in the project register”
- Bad example: “Meet with the shopkeeper regularly” (there is no content to decide, responsibility, or place to record)

### 6.3. Escalation

Separate the conditions under which the decision maker changes, such as purpose and scope, value for the parties concerned, cost and burden, quality and safety (including doubts about Agent output), and publication and rights. Make whose decision is needed the criterion, rather than urgency, and write the information that the initial responder passes to the decision maker.

- Good example: “When the work time is expected to exceed the limit, `PM` organizes a reduction proposal and a cancellation proposal, and `PO` decides”
- Bad example: “Report serious problems promptly”

### 6.4. Information management and publication

Define the categories needed, such as public, limited sharing, and recording prohibited, and map the information that can be handled by each means to where it is recorded. Copy decisions, issues, risks, and change requests separately into the `decision`, `issue`, `risk`, and `change-request` items in the project register, and show who copies verbal decisions.

- Good example: “`PM` copies verbal decisions into `decision` items in the project register, and files those that involve a change as `change-request` items”
- Bad example: “Record decisions” (there is neither a place to record nor a person who copies)

### 6.5. Revision triggers and unresolved matters

- Revise the plan when the stakeholders, decision gates, publication policy, or means of contact change.
- When you change the timing of contact, the decision path, or the means of sharing, show what has to be updated (the decision gates in the management plan, the check and approval tasks in the schedule, the decision makers in the escalation, and the channel settings) and who updates each, and write where to record the evidence that the change was reflected in the operation of contact.
- Attach `_UNDECIDED_` to unresolved matters, and show the open question, the impact on whom to inform, the timing, and the means, and the decision timing and decision maker.

## 7. Prohibited content

| Prohibited content                                                          | Reason                                             |
| --------------------------------------------------------------------------- | -------------------------------------------------- |
| Restating the stakeholder register or the list of Role codes                | The authoritative sources become scattered         |
| Writing the same information redundantly in meetings, reports, and channels | It leads to missed updates and excessive operation |
| Making a regular meeting without a purpose or evidence required             | Communication itself becomes a burden              |
| Writing the escalation conditions only as “when needed”                     | The decision timing becomes unclear                |
