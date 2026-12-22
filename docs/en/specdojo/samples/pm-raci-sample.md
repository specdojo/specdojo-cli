---
specdojo:
  id: specdojo:pm-raci-sample
  type: project
  status: draft
  rulebook: specdojo:pm-raci-rulebook
  based_on:
    - specdojo:people-and-organization-definition-standard
    - specdojo:pm-organization-sample
    - specdojo:pm-roles-sample
    - specdojo:pm-members-sample
  translated_from:
    locale: ja
    source_hash: 0e7042b5a6adc63315f567b4c0d7b4d071f1e13061e1ccb59d86409bc8de19fb
    date: "2026-12-23"
---

# RACI: Kinuya Candy Shop Sales Management System

## 1. Application policy

This document shows the responsibility boundaries of the initial release and the in-shop trial for recording sales, inventory, and sales on credit in a single shop with one tablet. E-commerce, multiple shops, full-scale accounting, and integration with suppliers are outside the initial scope, and routine work and generated views are not made into rows.

The columns are the leading roles in the [[specdojo:pm-organization-sample|Organization Definition]]. The columns for the specialist support roles `ARC`, `UX`, and `OPS` are omitted, and their advice is taken in by `DEV`, `BA`, and `PM` respectively. To make specialist support an independent task, revise the organization definition first.

Follow the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the symbols. Even when one role holds both `A` and `R`, keep the evidence of the work result separate from that of the decision. An AI Agent can support the work of `R` and `C`, but a human makes the decisions of `A`.

## 2. RACI by deliverable

The following shows the target ID and the responsibility of each role for each deliverable. The target ID is an ID in the deliverable catalog (a prefix when there is more than one of the same kind), or the name of a fictional app or record that is not bundled.

| Deliverable                                   | Target ID                                                                    | PO  | PM  | BA  | DEV | QE  |
| --------------------------------------------- | ---------------------------------------------------------------------------- | --- | --- | --- | --- | --- |
| Project overview, scope, and success criteria | `prj-overview`, `prj-scope`, `prj-success-criteria-and-acceptance-criteria`  | A   | C   | R   | C   | C   |
| Organization, role, and member definitions    | `pm-organization`, `pm-roles`, `pm-members`                                  | A   | R   | C   | I   | C   |
| Management plan, communication plan, and RACI | `pm-plan`, `pm-communication-plan`, `pm-raci`                                | C   | A/R | C   | I   | C   |
| User needs and operation design               | `bps-*`, `uis-*`                                                             | A   | C   | R   | C   | C   |
| Implementation and data design                | `sysd-index`, `bdd-*`, and the code of `kinuya-app`                          | C   | I   | C   | A/R | C   |
| Quality plan and test results                 | `pm-quality-management-plan`, `kinuya-st-report`, `kinuya-acceptance-record` | A   | C   | C   | C   | R   |
| Release candidate                             | Tag of the target version of `kinuya-app`                                    | A   | R   | C   | R   | C   |

## 3. RACI by decision and process

The following shows the final decision maker and the roles that do the work or are consulted for each decision and process. The ranges of decisions that overlap deliverable rows are described after the table.

| Decision and process                                                    | PO  | PM  | BA  | DEV | QE  |
| ----------------------------------------------------------------------- | --- | --- | --- | --- | --- |
| Decisions on value, scope, and priority                                 | A   | R   | C   | C   | C   |
| Decision on the limits of cost and participation time                   | A   | R   | C   | C   | C   |
| Work order, and management of issues and risks                          | C   | A/R | C   | C   | C   |
| User confirmation                                                       | A   | C   | R   | C   | C   |
| Acceptance and quality gate assessment                                  | A   | C   | C   | C   | R   |
| Decision on the response to unmet quality or a request for an exception | A   | C   | C   | C   | R   |
| Whether to adopt a change request                                       | A   | R   | C   | C   | C   |
| Decision on release and on continuation after the trial                 | A   | R   | C   | C   | C   |

- The `A` of work order and management of issues and risks decides on progress and coordination, and approval of the content of deliverables stays with the `A` of each deliverable row.
- The `A` in the row for the quality plan and test results checks the range of verification and the results, and the `A` in the row for the release candidate checks that preparation is complete. Whether use may start is decided in the decision rows of this table.
- In user confirmation, `BA` collects the results of operation and the opinions of the shop owner and the family users, and internal roles alone are not used as a substitute.
- In the decision on continuation after the trial, `BA` organizes the records by business day and the impressions of the users, and `PM` puts them together with the outlook for maintenance and handover as information for the decision.
- When quality is unmet, `QE` organizes the missing evidence and the proposed corrective action, and `PO` decides on holding and reassessment. `PO` follows the decision gates of the [[specdojo:pm-plan-sample|Management Plan]] and does not waive required conditions. When the scope or a criterion is changed, a change request is put through first.

## 4. Mapping to the schedule and executing parties

### 4.1. Main owner and what to compare against

The authoritative source of individual tasks is `kinuya-schedule` (a fictional record that is not bundled), shown in the management plan. Follow “Expanding owners into the schedule” in the People and Organization Definition Standard for comparing owners. The authoritative source of assignments is the [[specdojo:pm-members-sample|Member Definition]] for humans and `.specdojo/agent-members.yaml` for agents, and they are not duplicated in this document.

The following shows the main owner and the row of the RACI to compare against for each piece of target work.

| Target work                                                         | Main owner and `owner` | Corresponding row and what to compare                                                  |
| ------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------- |
| Create the user needs and operation design                          | `BA`                   | `R` of the deliverable row. The advice of `UX` is taken in                             |
| Approve the implementation and data design                          | `DEV`                  | `A/R` of the deliverable row. The work result and the approval are recorded separately |
| Prepare the introduction and handover of the release candidate      | `PM`                   | Of the two `R`s, the one for preparing introduction, recovery, and handover            |
| Build the target version of the release candidate                   | `DEV`                  | Of the two `R`s, the one for building and technical corrective action                  |
| Approve whether to release                                          | `PO`                   | `A` of the decision row. An approval task separate from the preparation work           |
| Carry out a technical review of the user needs and operation design | `DEV`                  | `C` of the deliverable row. A review task separate from creation                       |

### 4.2. What to update on a mismatch

The following shows the authoritative source that `PM` updates and the checks for each cause of a mismatch. `PM` checks the action of the task and the explicit `owner` in the WBS, distinguishes creation from approval and review, and decides what to correct. The main owner is not chosen again because of who is currently the owner in the schedule.

| Cause and specific example of the mismatch                                                                        | Authoritative source to update and checks                                                                               |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| The task to create the operation design is assigned to `DEV`                                                      | Correct the authoritative source of the task definition (the explicit `owner` in the WBS, or `kinuya-schedule`) to `BA` |
| The explicit `owner` in the WBS is `BA`, but the expanded result is `DEV`                                         | Correct the generation source or the expansion process, and regenerate. Do not edit the generated view directly         |
| An agreed change of responsibility (such as making specialist support an independent task) has not been reflected | Check the organization definition, correct this document, and then reflect the change in the WBS and schedule           |

While the cause or the responsibility is undecided, work that presupposes a change of owner is on hold.

## 5. Revision triggers

When one of the following changes occurs, check the corresponding matters and revise this document.

| Trigger                                                                                                | What to check                                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Initial scope, or merging, splitting, or retirement of deliverables                                    | Whether each deliverable leads to one row and its `A` and main owner, and what old references and follow-up tasks are switched to      |
| Adopted roles, or making specialist support an independent task                                        | Consistency of the organization definition with the columns and parties to consult, and the places to update in the WBS and schedule   |
| Change of owner in the schedule, introduction of a WBS, or splitting of a task                         | Whether the action and the main owner match. Follow “What to update on a mismatch” for how to correct                                  |
| Change of a decision gate, or a backlog of quality assessments                                         | The `A` of the decision row and the `R` that prepares the information, the parties to consult, and the impact on the decision deadline |
| Someone joining or leaving, or a change in the burden of holding multiple roles or in AI Agent support | Whether someone can take over the unfinished tasks, and whether the records of human decisions and of work can be kept separate        |

The revision ends when all of the following are met. Background and status are not accumulated in this table.

- The `A` and the main owner of each row are clear.
- The document is consistent with the organization, role, and member definitions, the WBS and schedule, and the [[specdojo:pm-communication-plan-sample|Communication Plan]].
- Nothing is missing from the handover.
