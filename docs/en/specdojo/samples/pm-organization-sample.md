---
specdojo:
  id: specdojo:pm-organization-sample
  type: project
  status: draft
  rulebook: specdojo:pm-organization-rulebook
  based_on:
    - specdojo:prj-overview-sample
    - specdojo:prj-stakeholder-register-sample
  translated_from:
    locale: ja
    source_hash: 34b090d90c86a3dedd0b8cbf079a749611ab0ad3b7ca84e084c77d4685e6aaea
    date: "2026-12-23"
---

# Organization Definition: Kinuya Candy Shop Sales Management System

## 1. Organization model

To keep up the records of sales, inventory, and sales on credit with a single shop and one tablet, the team has no specialized departments, and its members hold multiple roles. The shop representative takes on the human `PO`. The family user gives opinions in the operation check by `BA`, and has no accountability for approval of internal Roles. Even when the same person does both the work and the approval, the records of the work result and the approval are kept separate. An AI Agent supports drafting, organizing, implementation, and verification, and the human in the corresponding Role makes the final decision.

The following shows, for each area of responsibility, the design policy and who takes on the final decision, the execution, and the checks.

| Area of responsibility        | Design policy                                                                                                                | Final decision | Execution and checks                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------ |
| Value and scope               | Give priority to daily records, and decide on additions of functions and their priority                                      | `PO`           | `PM` (organizes the proposals for decision), `BA` (consulted on business viewpoints) |
| Business and user checks      | Check whether people other than the shopkeeper can also handle sales, inventory, and sales on credit with the same procedure | `PO`           | `BA`                                                                                 |
| Cost and participation burden | Decide the limits on cost and participation time, and revise plans that exceed them                                          | `PO`           | `PM`                                                                                 |
| Planning and coordination     | Manage the work order, progress, issues, and risks                                                                           | `PM`           | `PM`                                                                                 |
| Realization and design        | Implementation, data design, and technical corrective action                                                                 | `DEV`          | `DEV`                                                                                |
| Quality and acceptance        | Decide on acceptance for the in-shop trial from the quality plan and test results                                            | `PO`           | `QE`                                                                                 |
| Publication and continuation  | Preparation for introduction, handover on an incident, and whether to continue use                                           | `PO`           | `PM`, `DEV`                                                                          |

## 2. Role and owner policy

The following shows whether each standard role is adopted, and how it is handled in the project.

| Role code | Adopted / Not adopted | Reason for the decision and handling in the project                                                                     | Alternative when not adopted |
| --------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `PO`      | Adopted               | The shop representative decides on the purpose, the limits, acceptance, and publication and continuation                | -                            |
| `PM`      | Adopted               | Manages the work order and the participation burden up to the in-shop trial. At first, held together with other roles   | -                            |
| `BA`      | Adopted               | Handles the business operations of sales, inventory, and sales on credit, and the checks when the family is shopkeeping | -                            |
| `DEV`     | Adopted               | Leads implementation, data design, and corrections                                                                      | -                            |
| `QE`      | Adopted               | Verifies missed entries and balance errors from a viewpoint separate from implementation                                | -                            |
| `ARC`     | Adopted               | Specialist support for the configuration and the data management policy. `DEV` leads the design work                    | -                            |
| `UX`      | Adopted               | Specialist support for screen wording and operation explanations. `BA` leads the user checks                            | -                            |
| `OPS`     | Adopted               | Specialist support for introduction, incident response, and handover. `PM` leads the preparation for release            | -                            |

There are no standard roles that are not adopted, and no roles of our own.

`owner` values that can be used: `PO`, `PM`, `BA`, `DEV`, `QE`. The specialist support roles `ARC`, `UX`, and `OPS` are not used for `owner`.

The columns of the initial RACI are the five roles that can be used for `owner`, and the leading roles take the opinions of the three specialist support roles into the work results.

## 3. Authoritative sources and responsibility boundaries

The following shows the authoritative source of each type of information, and what this document handles about it.

| Information                                              | Authoritative source                                                                                  | What this document handles                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Common definitions of Role, Member, `owner`, and RACI    | [[specdojo:people-and-organization-definition-standard\|People and Organization Definition Standard]] | Decisions on how they are applied according to the size of the shop                 |
| Machine-readable definition of the adopted roles         | [[specdojo:pm-roles-sample\|Role Definition]]                                                         | Consistency with the adoption results of the eight roles                            |
| Human executing parties and the multiple roles they hold | [[specdojo:pm-members-sample\|Member Definition]]                                                     | Missing areas of responsibility and concentration of burden                         |
| Agent executing parties                                  | `.specdojo/agent-members.yaml` (put in place in the repository that uses it)                          | The boundary between the range of support and the decision responsibility of humans |
| Responsibility for deliverables and main decisions       | [[specdojo:pm-raci-sample\|RACI]]                                                                     | Consistency with the organization model                                             |
| Interests and information needs of stakeholders          | [[specdojo:prj-stakeholder-register-sample\|Stakeholder Register]]                                    | The distinction between internal Roles and confirmation by users                    |

## 4. Revision triggers

At the weekly progress check and when a change request is received, `PM` checks whether a trigger in the following table applies. Before adding Roles or dedicated people, consider whether changing the assignment of multiple roles and the work order is enough.

| Trigger                                                                                            | What to check                                                                                                         | What to update                                                                                                        | Decision maker                                                                      |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Someone proposes to join, leave, or be replaced                                                    | The responsibilities that can no longer be taken on, and who takes them over                                          | Member definition, RACI, and schedule. If the responsibility boundaries change, this document and the role definition | `PM` for reassignment, `PO` for adoption and whether a role can be used for `owner` |
| Waiting for work or approval because of holding multiple roles exceeded a due date in the schedule | Whether it was the actual work or the approval that stopped, and whether sharing resolves it                          | Member definition, RACI, and schedule. When separating roles, this document                                           | `PM` for the work order, `PO` for the limits on cost and participation time         |
| A scope change, an added deliverable, or specialist support made an independent task               | The impact on the range of business operations, design, and checks, and whether the existing roles can lead it        | This document, role definition, member definition, RACI, WBS, and schedule                                            | `PO`                                                                                |
| A candidate for the in-shop trial or publication, or a change in the range of operation            | Whether anyone is missing among those who perform introduction, recovery, and handover, and among the human approvers | This document, RACI, member definition, schedule, and stakeholder register                                            | `PO`                                                                                |
| An AI Agent is added or removed, or its support permissions change                                 | Whether approval is not delegated, and whether the work can be handed over to a human                                 | Agent definitions, this document, RACI, and schedule                                                                  | `PO`                                                                                |

When the adoption of a role or whether it can be used for `owner` has changed, `QE` checks that no `owner` with a role that cannot be used, no RACI column that is not adopted, and no task without someone to take it over remain, and `PM` closes the revision.
