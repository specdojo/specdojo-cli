---
specdojo:
  id: specdojo:prj-charter-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-charter-recipe
  sample: specdojo:prj-charter-sample
  template: specdojo:prj-charter-template
  translated_from:
    locale: ja
    source_hash: e645b3d3c10c967030fa9b755a1ab42518445e643b95fff453a88a0304352aad
    date: "2026-12-25"
---

# Project Charter Rulebook

This rulebook defines the criteria for writing a charter that records the authorization to initiate, the delegation of authority, and the conditions for later decisions, so that stakeholders can check “who approved what, and to what extent”.

## 1. General policy

- The target is a project charter that formally authorizes the existence of the project, and delegates the authority to proceed to detailed planning and initial preparation.
- The purpose is to state explicitly the project purpose, authorization target, range of authority, key premises, and budget limit in a form that the accountable approver can decide on.
- Approval of the charter does not automatically approve the start of full execution, external publication, major investment, or major scope changes. Handle these in a later GO / Not GO decision or change decision.
- Summarize the background, purpose, and expected benefits on the basis of the project overview, and do not maintain the detailed text in duplicate.
- Summarize the stakeholders, their expectations and concerns, and the necessary agreements on the basis of the stakeholder register.
- Delegate the detailed scope, success criteria, premises and constraints, team structure, schedule, risks, and communication to subsequent documents.
- **Common operation**: Follow the member definitions of the adopting project for role assignment (including the correspondence between the sponsor and the PO), and in the body call the role that has the authority to authorize the “accountable approver”. Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

```mermaid
flowchart LR
  POV["prj-overview<br/>Project overview"]
  STH["prj-stakeholder-register<br/>Stakeholder register"]
  PCH["prj-charter<br/>Project charter"]
  PSC["prj-scope<br/>Project scope"]
  SAC["prj-success-criteria-and-acceptance-criteria<br/>Success criteria and acceptance criteria"]
  PMP["pm-plan<br/>Project management plan"]

  POV --> PCH
  STH --> PCH
  PCH --> PSC
  PCH --> SAC
  PCH --> PMP

  classDef target stroke-width:4px
  class PCH target
```

## 3. File naming and IDs

### 3.1. Recommended location

- Place it in `docs/ja/projects/<project-id>/020-project-definition/prj-charter.md`.

### 3.2. Recommended document ID

- Recommended: `<project-id>:prj-charter`
- Example: `prj-0001:prj-charter`

### 3.3. Recommended filename

- Recommended: `prj-charter.md`

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                     | Required | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `project`                                                 | Yes      | Represents a management document of the project                                                                                                                                                                                                                                                                                                                                                                                                              |
| `rulebook` | `specdojo:prj-charter-rulebook`                           | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `based_on` | Documents that are the direct basis for the authorization | Optional | List only the direct basis for deciding on the authorization target, purpose, stakeholders, and delegation of authority. In the first version, center on `prj-overview` and `prj-stakeholder-register` as a rule. `pm-plan`, `pm-organization`, the detailed scope, the success criteria, and so on are documents created or detailed after the charter is approved; when you treat them as a direct basis of the first charter, state the reason explicitly |

## 5. Content requirements

Structure the project charter in the following order.

| Number | Heading                                         | Required | Content (main points)                                                                                                                                                          |
| ------ | ----------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1      | What is authorized                              | Yes      | Project name, ID, authorization target, what is not authorized, direct basis, and accountability for approval                                                                  |
| 2      | Project purpose                                 | Yes      | Summary of the purpose and expected benefits based on the project overview, and delegation to the success criteria document                                                    |
| 3      | High-level scope                                | Yes      | The authorized scope, what is out of scope, and undecided matters. Delegate the set of deliverables to the deliverable catalog                                                 |
| 4      | Initial stakeholders                            | Yes      | Initial stakeholders, involvement category, role code, and responsibility in the authorization decision                                                                        |
| 5      | Delegation of authority                         | Yes      | Authority delegated, decisions reserved for the accountable approver, and evidence                                                                                             |
| 6      | Key premises and constraints                    | Yes      | Premises, constraints, and the budget limit that directly bear on the authorization decision. Delegate the full set to the assumptions, constraints, and dependencies document |
| 7      | GO / Not GO decision on starting full execution | Yes      | Viewpoints to check before full execution, and where to record them                                                                                                            |
| 8      | Approval                                        | Yes      | Approval date, approver, approval target, and evidence link                                                                                                                    |
| 9      | Unresolved matters                              | Optional | Open questions that need a decision, their impact on the authorization and later decisions, and the interim handling                                                           |

## 6. Writing guidance

### 6.1. Common

- Include the project name in the H1. In the opening sentences directly under it, write in two or three sentences the target of the authorization to initiate, which authority is delegated to whom, the accountable approver, and that the start of full execution and external publication are not approved.
- Concentrate on the authorization to initiate and the delegation of authority, and do not anticipate the text of detailed plans or design. Do not anticipate subsequent documents as a basis; refer to them as where things are detailed.

### 6.2. What is authorized

- Show the project name, project ID, authorization target, what is not authorized, direct basis, and accountability for approval in a table.
- As a rule, limit the authorization target to initiation, detailed planning, and initial preparation.
- When full execution or publication is also authorized, state explicitly that the plan, team structure, budget limit, and quality conditions have been checked.
- Use a table with the two columns `Item` and `Content`, and add an `Authorization condition` row only when the approval is conditional. Follow “Approval and unresolved matters” for the requirements for recording the approval.

### 6.3. Project purpose

- Keep the opening to a summary of one or two sentences, and refer to the project overview as authoritative for the details of the background, necessity, and purpose.
- Break the expected benefits down into viewpoints by which the accountable approver can decide on approval or hold. Use a table with the two columns `Viewpoint` and `Expected benefit to check in the authorization decision`.
- The expected benefits of the project overview are authoritative for numerical targets, measurement methods, and medium- and long-term indicators; do not restate them in the charter.
- The success criteria document is authoritative for the viewpoints for judging success and the acceptance criteria; do not create a dedicated section, and refer to it from this section.

### 6.4. High-level scope

- Show only the rough scope authorized at the time of initiation.
- Separate `In scope`, `Out of scope`, and `Undecided` in the three columns `Category`, `Content`, and `Where it is detailed`. Connect in scope and out of scope to the scope document, and undecided to the unresolved matters.
- In a project that uses AI Agents, describe the activities they support and the range delegated to them. This is not needed when they are not used.
- The deliverable catalog is authoritative for the list, location, and derivation of the set of deliverables and for the list of documents created after the charter is approved; do not create a dedicated section, and refer to it from this section.

### 6.5. Initial stakeholders

- From the stakeholder register, summarize only the main stakeholders who concern the authorization decision and the delegation of authority.
- Show the stakeholder ID, stakeholder name, involvement category, corresponding role code, and main responsibility in the authorization decision. Do not restate the definition or assignment of roles.

### 6.6. Delegation of authority

- Show the authority to decide on the authorization to initiate, detailed planning, and the start of full execution in the five columns `Item`, `Approving authority`, `Responsible party`, `Party to consult`, and `Evidence`.
- Separate the authority delegated from the decisions reserved for the accountable approver. State explicitly the budget limit, whether to publish, the license, major scope changes, and GO / Not GO as the boundary.

### 6.7. Key premises and constraints

- The assumptions, constraints, and dependencies document is authoritative for the full set of premises and constraints; include only matters that directly bear on the authorization decision (budget limit, suitability for publication, and human responsibility for decisions).
- Make the budget limit specific as a limit on cost, external expenditure, or operational burden, or as a constraint that does not allow additional expenditure.
- If the budget limit is undecided, state explicitly that it is undecided, whether additional expenditure is allowed, and when it will be decided.

### 6.8. GO / Not GO decision on starting full execution

- Define viewpoints by which it can be decided whether to proceed to the start of full execution, external publication, or major investment, or to continue, replan, or cancel.
- Include consistency with the purpose, suitability for publication, budget limit, team structure, and quality in the decision viewpoints.
- For each viewpoint, show what to check, the pass criteria, and where to record the result of the decision. Compare consistency with the purpose with the overview, the team structure with the organization definition, and quality with the quality management plan, and also check the conditions on the budget limit and the scope of publication. If an unmet condition remains, put the decision to start on hold.

### 6.9. Approval and unresolved matters

- The four columns `Approval date`, `Approver`, `Approval target`, and `Evidence link` are required in the approval history. Do not include a version number.
- In the evidence link, write a record (such as a `decision` item in the project register, Pull Request, issue, or meeting minutes) that can identify both the expression of the intention to approve and the state of the approved document.
- `status` in the frontmatter represents the maturity of the document, and the approval history represents the authorization state of the project; they are independent axes. Do not treat the project as formally authorized on the basis of `ready` alone. Check the authorization state by the approver, approval date, evidence, and fulfillment of the authorization condition.
- For unresolved matters, describe the open question, the impact on the authorization or GO / Not GO, and the interim handling, and identify the conditions that have to be resolved before the later decision.

## 7. Prohibited content

| Prohibited content                                                                                         | Reason                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Confusing approval of the charter with approval of the start of full execution or external publication     | The responsibility boundary between the authorization to initiate and later decisions breaks down |
| Not describing the authorization target or what is not authorized                                          | The accountable approver cannot decide on the range of authorization                              |
| Not describing the budget limit or the handling of additional expenditure                                  | The cost boundary needed for the approval decision becomes unclear                                |
| Writing that the project is formally authorized when the approver, approval date, or evidence is undecided | Accountability and auditability are lost                                                          |
| Writing too much of the detailed scope, acceptance criteria, or design details in the charter              | It results in duplicate maintenance with subsequent documents                                     |
| Writing success criteria or GO / Not GO conditions only in vague words                                     | It becomes harder to decide and to reproduce the decision                                         |
