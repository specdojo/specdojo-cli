---
specdojo:
  id: specdojo:prj-assumptions-constraints-dependencies-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-assumptions-constraints-dependencies-recipe
  sample: specdojo:prj-assumptions-constraints-dependencies-sample
  template: specdojo:prj-assumptions-constraints-dependencies-template
  based_on:
    - specdojo:rulebook-authoring-standard
  supersedes: []
  translated_from:
    locale: ja
    source_hash: b19fda43c5bd3954601fbced9c3fafd48c78b77e7af3c1ac69e5ec1672cfc5db
    date: "2026-12-29"
---

# Assumptions, Constraints, and Dependencies Rulebook

This rulebook organizes the conditions that must hold for the project, the limits to observe, and the dependencies on external parties and preceding deliverables, and defines the decision criteria for the impact of and response to a change.

## 1. General policy

- Describe the impact, checking method, trigger, owner, and response for each item.
- Separate assumptions as “conditions placed as holding”, constraints as “limits to observe”, and dependencies as “conditions received from others, external services, preceding deliverables, and so on”.
- Do not register again what is out of scope, boundaries, or responsibilities already decided in a higher-level document, or matters that already have continuing monitoring and a place to record; delegate them to the authoritative source at the beginning of the section concerned. A condition that has only a conclusion and no monitoring mechanism may be registered by showing the document and section it is expanded from and adding the checking method, trigger, owner, and response. Check that the condition actually exists in what you delegate to.
- The document does not replace the details of planning, design, or implementation, or the `risk` items in the project register. Delegate the necessary details to their respective deliverables.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

```mermaid
flowchart LR
  SCOPE["Project scope"]
  ACD["Assumptions, constraints, and dependencies"]
  IMPACT["Impact assessment"]
  CHANGE["Change management"]

  SCOPE --> ACD --> IMPACT --> CHANGE

  classDef target stroke-width:4px
  class ACD target
```

## 3. File naming and IDs

### 3.1. Location and document ID of the deliverable

- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common rules of location and naming.
- Place this kind of deliverable in `020-project-definition/prj-assumptions-constraints-dependencies.md`, and make the document ID `<project-id>:prj-assumptions-constraints-dependencies`.
- Distinguish the document ID from the item IDs, and use both to refer to a row from another document.

### 3.2. Item ID

- Start the item IDs from `ACD-A01` for assumptions, `ACD-C01` for constraints, and `ACD-D01` for dependencies, and continue from the largest number already assigned for each type. Pad the number with a zero when it has fewer than two digits, and increase the digits from the 100th item on.
- Make each item ID unique within the document, and do not change it after it is assigned, even when the content is corrected or the rows are reordered. Do not reuse a retired ID for another condition.
- To change the type, retire the old item and assign a new ID, and keep the old and new IDs and the reason in the change record.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                        | Required | Description                                                                                                                                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `project`                                                    | Yes      | Follow the `deliverable_type` of this document                                                                                                                                                                                                                                                                                       |
| `rulebook` | `specdojo:prj-assumptions-constraints-dependencies-rulebook` | Yes      | Declare the ID of this rulebook                                                                                                                                                                                                                                                                                                      |
| `based_on` | Higher-level deliverables directly referred to as the basis  | Optional | List the scope and so on. To use the charter as a basis too, first add `prj-charter` to `depends_on` in the catalog. Do not confuse them with references to what is affected, such as plans and technical materials. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The following sections are required, in the order of the table. Manage the assumptions, constraints, and dependencies by item ID. Do not omit a section that has nothing to register; describe the reason that nothing applies and the condition for adding something.

| Section                          | Purpose and required information for the decision                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assumptions                      | Shows the basis of the conditions placed for the plan to hold, the impact when they break, and how to check and respond.                            |
| Constraints                      | Shows the limits to observe and the scope of application, and how to detect and respond to a deviation.                                             |
| Dependencies                     | Shows the conditions received from others, why they are needed, how to judge whether they hold, and the response to a change.                       |
| Impact assessment and response   | Shows the impact of a change on subsequent deliverables and plans, and how the first response and the final decision are divided.                   |
| Monitoring and change management | Shows the revision triggers, the content of the change record and where to keep it, and the responsibility for consequential updates and reporting. |

## 6. Writing guidance

### 6.1. Assumptions

- Word the checking method so that it is clear “who can detect a change by looking at what”.
- Mark a provisional assumption with `_ASSUMPTION_` and a basis waiting for confirmation with `_TODO_`, and leave where to confirm it.
- Handle the availability of infrastructure provided from outside on a continuing basis, such as repositories, devices, work environments, and external tools, as “Dependencies”. Even when the expected participation of people is an assumption, separate the condition of receiving specific advice, approval, or a deliverable as a dependency.

Good example: To “People who cooperate in the representative trial can be secured”, add the basis for recruiting them, who checks before the trial, and the decision to defer if they are not secured. Bad example: Register “The device used in the shop is available” as an assumption, or restate the single-shop operation already decided in the scope.

Recommended table:

| ID  | Description | Basis | Impact | Monitoring and checking method | Trigger of change | Owner | Response |
| --- | ----------- | ----- | ------ | ------------------------------ | ----------------- | ----- | -------- |

### 6.2. Constraints

- Write a technical constraint not as a list of specific product names, but as a limit on freedom of choice, compatibility, suitability for publication, or operation.
- For a constraint on public information, write both the policy of not handling personal, confidential, or nonpublic information, and the procedure for removing it or deciding when it is detected.

Good example: To “Do not start additional expenditure while there is no approved budget limit”, add the check of the approval evidence before ordering, and the response of asking the responsible human for a decision when it is not approved. Bad example: Write only “Be careful with the budget”, and do not show the scope of application or the condition of deviation.

Recommended table:

| ID  | Description | Scope of application | Impact | Monitoring and checking method | Deviation trigger | Owner | Response |
| --- | ----------- | -------------------- | ------ | ------------------------------ | ----------------- | ----- | -------- |

### 6.3. Dependencies

- As what the project depends on, state explicitly not only external services but also preceding deliverables, approvals, decisions, and things provided.
- In “Condition for receipt and for holding”, describe both the state judged as holding, and who checks which evidence and when. Show a deadline or a decision event, and when the verification procedure is in another document, refer to that authoritative source.
- When the creation or acceptance of a deliverable is a dependency, make it possible to refer to the target deliverable ID, the applicable acceptance criteria and quality gate, and the authoritative source of the evidence. Do not make a document a dependency only because you read it as the basis for this document.
- Mark a dependency that is waiting for a decision with `_UNDECIDED_`, and show the open question, the impact if it does not hold, and the interim handling.
- For a dependency that includes more than one decision, separate the part decided in a `decision` item in the project register from the undecided part. Do not treat the whole dependency as holding on the basis of a partial decision.

Good example: Make the shop device what the project depends on, and write “The operation check before opening confirms that the user representatives can record during business hours.” Bad example: Write only “There is a device” or “Approved”, and do not show the evidence for checking the availability or what was approved.

Recommended table:

| ID  | What it depends on and condition | Why it is needed | Condition for receipt and for holding | Trigger of change | Owner | Response |
| --- | -------------------------------- | ---------------- | ------------------------------------- | ----------------- | ----- | -------- |

Each column of the table represents a required meaning. “What it depends on and condition” shows the thing, decision, or continuing provision received, and “Why it is needed” shows the work that needs it and the impact if it does not hold.

### 6.4. Impact assessment and response

- Show the impact specifically for the areas concerned, such as scope, due dates, cost, quality, suitability for publication, and operational responsibility.
- In the response, describe which of removal, mitigation, acceptance, or a new decision is carried out, and who decides next.
- Make the owner the person who takes on checking the status and the first response, and distinguish the owner from the final decision maker and the range for which a decision is requested.

Good example: Write “If the acceptance of something the project depends on is delayed, the owner identifies the affected deliverables and work, presents a proposal for changing the order or due dates to the decision maker, and confirms whether to start.” Bad example: Write only “Adjust if delayed”, and do not show what is affected or the next decision maker.

Recommended table:

| Type of change | Main areas affected | What to check first | First response and decision | Response |
| -------------- | ------------------- | ------------------- | --------------------------- | -------- |

### 6.5. Monitoring and change management

- Instead of “Check regularly”, describe specific revision triggers, such as when the scope or the set of kata changes.
- In the change record, keep the item ID, content of the change, range of impact, decision maker, response status, and time of the recheck.
- Identify the scope, plans, schedule, and acceptance criteria affected by the change of a condition, and link the change record and the consequential update work by item ID.

Good example: Write “When the device is found to be unavailable, keep the target ID, affected work, alternative, and time of the recheck in the change record. Make the check of recovery preceding work for the start of the trial in the schedule.” Bad example: Write only “Update as needed”, and do not show what to update accordingly.

## 7. Prohibited content

| Prohibited content                                                          | Reason                                                                                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Restating as rows the decisions of higher-level documents such as the scope | It results in duplicate maintenance with the authoritative source, and leads to missed updates and contradictions. |
| Mixing assumptions, constraints, and dependencies without a type            | The nature of the conditions and how to respond to them cannot be distinguished.                                   |
| Registering an item without an impact, trigger, owner, or response          | It cannot be used for decisions and responses when a change occurs.                                                |
| Treating the whole dependency as holding on the basis of a partial decision | Work that depends on a condition that does not hold yet is started.                                                |
