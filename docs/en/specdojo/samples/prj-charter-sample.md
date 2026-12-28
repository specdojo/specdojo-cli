---
specdojo:
  id: specdojo:prj-charter-sample
  type: project
  status: draft
  rulebook: specdojo:prj-charter-rulebook
  based_on:
    - specdojo:prj-overview-sample
    - specdojo:prj-stakeholder-register-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 92a9cda514f45f2cc0694f417392ba9510b73ce7fc938ad6710421bfd5baaa0f
    date: "2026-12-28"
---

# Project Charter: Kinuya Candy Shop Sales Management System

This document authorizes the initiation of building the Kinuya Candy Shop sales management system, and delegates to the developer the authority for organizing requirements, detailed planning, and initial preparation. The accountable approver is the shop representative (`PO`), and this document does not approve the start of full execution or external publication.

## 1. What is authorized

The following table shows what this document authorizes and does not authorize, and the basis and accountability for approval.

| Item                        | Content                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Project name                | Building the Kinuya Candy Shop Sales Management System                                                                 |
| Project ID                  | `prj-0001`                                                                                                             |
| What is authorized          | Initiation, detailed planning, and initial preparation                                                                 |
| What is not authorized      | Start of full execution, external publication, additional expenditure, and major scope changes                         |
| Direct basis                | [[specdojo:prj-overview-sample\|Project Overview]], [[specdojo:prj-stakeholder-register-sample\|Stakeholder Register]] |
| Accountability for approval | Shop representative (`PO`)                                                                                             |

## 2. Project purpose

The purpose is to create a state in which sales, inventory, and outstanding credit balances are recorded with a system that the shop representative can use without strain, and can be checked with the same procedure when a family user minds the shop, and to reduce stockouts and inventory waste. The [[specdojo:prj-overview-sample|Project Overview]] is authoritative for the background, the impact if the current situation continues, numerical targets, and measurement methods.

| Viewpoint               | Expected benefit to check in the authorization decision                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| Sharing of records      | Sales, inventory, and sales on credit can be recorded by the same criteria                                     |
| Business continuity     | Shopkeeping is easier to continue even when the shop representative is absent                                  |
| Checking of balances    | Outstanding credit balances can be checked in a short time                                                     |
| Consistent procedure    | The shop representative and the family users can use the same operating procedure                              |
| Stockouts and inventory | The accumulated records can be used for purchasing to reduce stockouts of popular products and inventory waste |

The [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]] is authoritative for the viewpoints for judging success and the acceptance criteria.

## 3. High-level scope

The following table shows what is in scope, out of scope, and undecided at the time of authorization, and the document that details each of them.

| Category     | Content                                                                                                                                                                                       | Where it is detailed                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| In scope     | Recording and checking of over-the-counter sales, inventory, and sales on credit in a single shop, and organizing requirements, planning, and preparing for acceptance of the initial release | [[specdojo:prj-scope-sample\|Scope]]                         |
| In scope     | Support by AI Agents for drafting, organizing, and verification. Humans carry out approval and final decisions                                                                                | [[specdojo:pm-organization-sample\|Organization Definition]] |
| Out of scope | E-commerce integration, management of multiple shops, full-scale accounting integration, and integration with supplier systems                                                                | [[specdojo:prj-scope-sample\|Scope]]                         |
| Undecided    | Policy for offline operation, target date of the initial release, and cost limit                                                                                                              | “Unresolved matters”                                         |

The [[specdojo:dct-index-sample|Deliverable Catalog Index]] is authoritative for the set of deliverables and the documents created after the charter is approved.

## 4. Initial stakeholders

The following table shows the stakeholders who concern the authorization decision, and the responsibilities they have in it.

| ID                  | Stakeholder         | Involvement category     | Corresponding role code | Main responsibility in the authorization decision                                                                                                                |
| ------------------- | ------------------- | ------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STH-SHOP-OWNER`    | Shop representative | Sponsor / decision maker | `PO`, `OPS`             | Decides on the purpose, priority functions, budget limit, and whether to make the initial release                                                                |
| `STH-DEVELOPER`     | Developer           | Person who executes      | `PM`, `BA`, `DEV`       | Creates plans within the authorized range, and shows the impact of changes to the shop representative                                                            |
| `STH-PEER-REVIEWER` | Peer reviewer       | Person who executes      | `QE`                    | Compares the acceptance criteria with the verification results, and passes to the shop representative the information for deciding on acceptance and publication |
| `STH-TECH-MENTOR`   | Technical mentor    | External collaborator    | `ARC`                   | Advises on the design policy                                                                                                                                     |
| `STH-FAMILY-USER`   | Family user         | User / person affected   | `UX`                    | Checks the usability during shopkeeping and the method of handoff                                                                                                |

The [[specdojo:prj-stakeholder-register-sample|Stakeholder Register]] is authoritative for the expectations, concerns, and necessary agreements of each stakeholder.

## 5. Delegation of authority

The following table shows the approving authority, responsible party, and party to consult for each item to decide, and the evidence in which the decision is kept.

| Item                      | Approving authority        | Responsible party | Party to consult | Evidence                                                              |
| ------------------------- | -------------------------- | ----------------- | ---------------- | --------------------------------------------------------------------- |
| Authorization to initiate | Shop representative (`PO`) | Developer (`DEV`) | Family user      | The table in “Approval”                                               |
| Detailed planning         | Shop representative (`PO`) | Developer (`DEV`) | Family user      | Approval record of the plan                                           |
| Start of full execution   | Shop representative (`PO`) | Developer (`DEV`) | Family user      | `decision` item in the project register with the GO / Not GO decision |

The decisions reserved for the shop representative are as follows.

- Change of the initial scope
- Deciding or increasing the cost limit, and expenditure on external services and equipment
- Whether to publish, and what is published
- Deciding the license policy
- Start of full execution

## 6. Key premises and constraints

The following table shows the premises and constraints that detailed planning follows, and the document that details each of them.

| Category   | Content                                                                                                                                                  | Where it is detailed                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Premise    | The shop representative makes the final business decisions, and the system supports recording and checking                                               | [[specdojo:prj-assumptions-constraints-dependencies-sample\|Assumptions and Constraints]] |
| Constraint | The cost limit is _UNDECIDED_. No external expenditure is made until it is decided                                                                       | “Unresolved matters”                                                                      |
| Constraint | Customer information is kept to a minimum, and published documents do not include personal information, secrets, or nonpublic organizational information | [[specdojo:prj-assumptions-constraints-dependencies-sample\|Assumptions and Constraints]] |

## 7. GO / Not GO decision on starting full execution

Check whether full execution may start with the viewpoints in the following table, and decide GO if all pass criteria are met. While any viewpoint does not meet its pass criteria, the start of full execution and external publication are on hold.

| Decision viewpoint           | What to check                                                                                 | Pass criteria                                                                                                                                                                                        | Where to record                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Consistency with the purpose | Priority functions and what is published                                                      | All of them correspond to the purpose in the overview, and the shop representative has confirmed them                                                                                                | [[specdojo:pm-plan-sample\|Management Plan]], `decision` item in the project register                            |
| Suitability for publication  | Screens, documents, and records to be published                                               | They contain no information that must not be published, and the scope of publication has been approved                                                                                               | `decision` item in the project register, Pull Request                                                            |
| Budget limit                 | Expenditure and operational burden                                                            | The cost limit has been approved, and the planned expenditure is within the limit                                                                                                                    | `decision` item in the project register                                                                          |
| Team structure               | Roles in the organization definition, and assignment of responsibility for each piece of work | Exactly one person is responsible for each piece of work, and the approving authority for the decisions reserved for the shop representative in “Delegation of authority” is the shop representative | [[specdojo:pm-organization-sample\|Organization Definition]], [[specdojo:pm-raci-sample\|RACI]]                  |
| Quality                      | Quality criteria and ways of checking set before implementation                               | The pass criteria, ways of checking, evidence, and verifiers of each gate are set in the quality management plan, and the shop representative has agreed to them                                     | [[specdojo:pm-quality-management-plan-sample\|Quality Management Plan]], `decision` item in the project register |

Passing the “Technical and publication” and “Initial acceptance” gates in the quality management plan is not included in the conditions for starting full execution; it is decided at the “Initial release and start of in-shop trial” gate in the [[specdojo:pm-plan-sample|Management Plan]].

## 8. Approval

The following table shows what the shop representative approves, and the entry fields for the approval date and evidence.

| Approval date | Approver                   | Approval target                                                                                      | Evidence link |
| ------------- | -------------------------- | ---------------------------------------------------------------------------------------------------- | ------------- |
| _UNDECIDED_   | Shop representative (`PO`) | Authorization to initiate, and delegation of authority for detailed planning and initial preparation | _UNDECIDED_   |

The authorization to initiate is treated as not approved until the approval date and evidence link are recorded.

## 9. Unresolved matters

The following table shows the open questions not decided at the time of authorization, their impact, and the handling until they are decided.

| Open question                      | Impact                                                                           | Interim handling                                                                                                                                                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cost limit                         | Work that involves expenditure and the budget limit cannot be assessed           | No external expenditure is made until the shop representative approves it as U-01 of the [[specdojo:pm-plan-sample\|Management Plan]]                                                                                                   |
| Target date of the initial release | Milestones cannot be set                                                         | As U-03 of the [[specdojo:pm-plan-sample\|Management Plan]], candidates are agreed on before the start of preparation, and the date is decided before the initial release                                                               |
| Policy for offline operation       | The records and acceptance criteria for days with a loss of communication change | As ACD-D03 of the [[specdojo:prj-assumptions-constraints-dependencies-sample\|Assumptions and Constraints]], the shop representative decides before initial operation starts. Until it is decided, it is out of the scope of acceptance |
