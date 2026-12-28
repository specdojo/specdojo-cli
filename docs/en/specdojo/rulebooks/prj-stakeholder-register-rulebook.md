---
specdojo:
  id: specdojo:prj-stakeholder-register-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-stakeholder-register-recipe
  sample: specdojo:prj-stakeholder-register-sample
  template: specdojo:prj-stakeholder-register-template
  translated_from:
    locale: ja
    source_hash: 991268a331c350ce3dbcff698fc249448291e4b2df3f6955c863aa79fbc22a62
    date: "2026-12-28"
---

# Stakeholder Register Rulebook

This rulebook defines how to organize the stakeholders of a project from the business value and the impact on users, and how to define the matters to agree on, the engagement policy, and the inputs to the subsequent communication plan.

## 1. General policy

- The target is the individuals, organizations, and groups involved in decision making, execution, use, operation, or external collaboration, or affected by the project.
- The purpose is to make the interests and influence of stakeholders visible, and to prevent missed agreements and overlooked impact on users.
- Delegate the operation of meeting bodies, delivery frequency, and meeting minutes to the communication plan, and handle only the needs that are its inputs.
- A stakeholder shows the relationship with a person or organization, and is distinguished from a role, which is the responsibility for a task. Write the role code alongside only when there is a corresponding role.
- Do not register an AI Agent or tool itself; describe the person or organization responsible for its inputs, constraints, and checks.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

This document turns the purpose, users, and expected benefits in the overview into specific matters to agree on and an engagement policy. It passes the information needs, the need for agreement or reporting, and the evidence requirements to the subsequent communication plan.

## 3. File naming and IDs

### 3.1. Recommended location

- Place it in `docs/ja/projects/<project-id>/020-project-definition/prj-stakeholder-register.md`.
- Separate personal contact details, nonpublic information about interests, and detailed contact networks into management materials with restricted access.

### 3.2. Recommended document ID

- Recommended: `<project-id>:prj-stakeholder-register`
- Example: `prj-0001:prj-stakeholder-register`
- Distinguish the document ID from stakeholder IDs. Use the `STH-<KEY>` format for stakeholder IDs, and refer to the same stakeholder by the same ID in all tables.

### 3.3. Recommended filename

- Recommended: `prj-stakeholder-register.md`

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                | Required | Description                                                                                                                                                                                                                                             |
| ---------- | -------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                                                            | Yes      | Represents a management document of the project                                                                                                                                                                                                         |
| `rulebook` | `specdojo:prj-stakeholder-register-rulebook`                         | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                        |
| `based_on` | Documents used as the direct basis, such as the overview and charter | Optional | List the direct basis, such as the overview and charter, on which the stakeholders, expectations, and matters to agree on were decided. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

The `template` is authoritative for the skeleton (heading order, tables, and entry fields), and the requirement level and acceptance criteria of each section are defined as follows.

| Section                     | Required | Purpose and acceptance criteria                                                                                                                                                                                 |
| --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stakeholder list            | Yes      | Identify the parties to coordinate with. Show the ID, stakeholder name, involvement category, affiliation / organization, corresponding role code, main responsibility, and notes (such as the usage situation) |
| Influence/interest analysis | Yes      | Decide the priority of involvement. Map the influence, interest, expectations, concerns, necessary agreement, and basis for the evaluation                                                                      |
| Engagement policy           | Yes      | Close the gaps in involvement. Map the current state, target, response, responsible person, deadline, and evidence                                                                                              |
| Communication requirements  | Yes      | Show the inputs to the detailed plan. Describe the information need, preferred channel, need for agreement or reporting, evidence requirement, and reflection in the communication plan                         |
| Revision triggers           | Yes      | Show the triggers for re-evaluating the impact on stakeholders. Describe the update trigger, what to revise, the person responsible for the revision, the approver, and the evidence                            |

## 6. Writing guidance

### 6.1. Stakeholder list

- Always include in the involvement category a word for one of the categories: decision making, execution, use, operation, external collaboration, or being affected. A form that names the person, such as “decision maker” or “person who executes”, a supplementary word such as “sponsor”, and more than one category written with the `/` separator are allowed.
- For the stakeholder name, give priority to role names, organization names, and group names over personal names.
- Show the main responsibility and how the stakeholder is involved in the project in one row.
- Do not register the same target twice under different names.
- For the corresponding role code, use only adopted ones, and do not assign one to an external group to which none applies.

### 6.2. Influence/interest analysis

- Evaluate the influence and interest as High / Medium / Low, on the basis of the impact on policy, scope, use, and reaching agreement.
- Map the expectations and concerns to the “necessary agreement”, which is what is checked and approved for the start, changes, publication, use, and operation.
- Do not leave the necessary agreement blank for any stakeholder. For High stakeholders, also place a row in the engagement policy, and do not leave the engagement policy blank.

| Evaluation | Criterion for influence                                                         | Criterion for interest                                                |
| ---------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| High       | Directly influences the policy, scope, priorities, or whether to publish or use | Needs continuing checks and decisions on the outcomes or progress     |
| Medium     | Affects some of the deliverables, use, operation, or reaching agreement         | Needs checks and coordination at milestones or when something changes |
| Low        | The influence is limited or indirect                                            | Notification, or sharing when needed, is sufficient                   |

### 6.3. Engagement policy

- In this document, “engagement policy” refers to the rows of this section (current state, target, response, responsible person, deadline, and evidence).
- Contrast the current state with the target, and write the response that closes the gap.
- Use an action whose purpose is clear: providing information, consulting, reaching agreement, requesting approval, involving people, or reducing risk.
- Make the evidence traceable through records such as meeting minutes, `decision` items in the project register, Issues, and Pull Requests. For an undecided engagement policy or deadline, state explicitly the open question and the impact on users.

### 6.4. Communication requirements

- For the information need, show the information received and the decision or check made with it.
- For the preferred channel, show the means, such as face-to-face, an Issue, a document, or a public page.
- When a detailed plan is created, pass the information needs and evidence requirements to it as inputs, and do not maintain the same delivery plan in duplicate.

### 6.5. Revision triggers

- Revise this document when the overview, scope, team structure, publication policy, or main impact on users changes.
- When a regular revision is carried out, state explicitly what is checked and the approver, not only the cycle.
- Make the addition or removal of stakeholders, changes in involvement, and the impact on the sections and the communication plan that use the same ID traceable through change differences or the `decision` items in the project register.

## 7. Prohibited content

| Prohibited content                                                                    | Reason                                                                                       |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Missing role, responsibility, or involvement category                                 | The parties to coordinate with and the impact on users cannot be determined                  |
| Evaluation of influence or interest without a basis                                   | The priority of the response cannot be explained                                             |
| Blank necessary agreement                                                             | The decision maker and the matters to agree on cannot be identified                          |
| Using a stakeholder ID as the owner of a task                                         | Stakeholders are confused with roles, which are responsibilities                             |
| Guessing a role code that is not adopted                                              | It becomes inconsistent with the organization and responsibility definitions                 |
| Describing personal contact details, nonpublic information, or confidential interests | There is an information management risk at publication                                       |
| Duplicate maintenance of detailed meeting operation or delivery plans                 | It results in duplicate maintenance with the communication plan                              |
| Registering an AI Agent or tool itself as a stakeholder                               | The relationship with the person or organization that has the responsibility becomes unclear |
